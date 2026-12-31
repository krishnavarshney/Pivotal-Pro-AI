import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createGunzip } from 'zlib';
import {
  encryptSecret,
  isEncrypted,
  isMasked,
  maskSecret,
  readKey,
} from '../common/secrets';
import { assertFits, inTurn, mb, SLOW, storageWrite } from '../common/storage';
import { PrismaService } from '../prisma/prisma.service';
import type { SafeRequest } from '../proxy/safe-fetch';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  ConnectionDetailsDto,
  CreateDataSourceDto,
  UpdateDataSourceDto,
} from './dto/data-source.dto';

/** Compressed size. CSV-like data usually shrinks 5-10x, so 10 MB is roughly 50-100 MB of CSV. */
export const MAX_DATASET_BYTES = mb('MAX_DATASET_MB', 10);
const MAX_UNCOMPRESSED_BYTES = mb('MAX_DATASET_UNCOMPRESSED_MB', 300);

const withRelations = {
  transformations: { orderBy: { order: 'asc' } },
  content: { select: { rowCount: true, byteSize: true, updatedAt: true } },
} satisfies Prisma.DataSourceInclude;

type SourceRow = Prisma.DataSourceGetPayload<{ include: typeof withRelations }>;

/** The key never leaves the server. */
const hideKey = (stored: Prisma.JsonValue) => {
  const details = stored as ConnectionDetailsDto | null;
  return details?.apiKey
    ? { ...details, apiKey: maskSecret(readKey(details.apiKey)) }
    : details;
};

/** Maps the stored row to the shape the UI uses. Row data is fetched separately. */
const toResponse = ({
  fieldsSchema,
  content,
  connectionDetails,
  lastSyncedAt,
  ...source
}: SourceRow) => ({
  ...source,
  connectionDetails: hideKey(connectionDetails),
  fields: fieldsSchema,
  rowCount: content?.rowCount ?? 0,
  byteSize: content?.byteSize ?? 0,
  lastSync: lastSyncedAt ?? content?.updatedAt ?? null,
});

/**
 * Streams through the upload without buffering the inflated data, so memory stays
 * flat on a small instance and a gzip bomb is cut off at the size limit.
 */
async function assertGzippedJsonArray(bytes: Buffer): Promise<void> {
  let size = 0;
  let first = 0;
  let last = 0;
  const gunzip = createGunzip();
  gunzip.end(bytes);
  try {
    for await (const chunk of gunzip as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_UNCOMPRESSED_BYTES)
        throw new PayloadTooLargeException(
          'Dataset is too large once unpacked.',
        );
      first ||= chunk[0];
      last = chunk[chunk.length - 1];
    }
  } catch (error) {
    if (error instanceof PayloadTooLargeException) throw error;
    throw new BadRequestException('Dataset upload is not valid gzip data.');
  }
  if (first !== 0x5b || last !== 0x5d)
    throw new BadRequestException('Dataset must be a JSON array of rows.');
}

@Injectable()
export class DataSourcesService {
  /**
   * Prisma needs many times the size of a value in memory. Whole datasets in one call
   * got a 512 MB server killed, so they go to and from the database in pieces.
   * 256 KB peaked about 100 MB lower than 1 MB and was as fast.
   */
  pieceBytes = 256 * 1024;

  constructor(
    private prisma: PrismaService,
    private workspaces: WorkspacesService,
  ) {}

  async create(userId: string, dto: CreateDataSourceDto) {
    await this.workspaces.assertOwner(userId, dto.workspaceId);
    const { fields, connectionDetails, ...rest } = dto;
    const details = connectionDetails && { ...connectionDetails };
    if (details?.apiKey)
      details.apiKey = isMasked(details.apiKey)
        ? undefined // a mask is not a key
        : encryptSecret(details.apiKey);
    const source = await storageWrite(this.prisma, userId, (tx) =>
      tx.dataSource.create({
        data: { ...rest, connectionDetails: details, fieldsSchema: fields },
        include: withRelations,
      }),
    );
    return toResponse(source);
  }

  async findAll(userId: string, workspaceId: string) {
    const sources = await this.prisma.dataSource.findMany({
      where: { workspaceId: workspaceId ?? '', workspace: { userId } },
      include: withRelations,
      orderBy: { createdAt: 'asc' },
    });
    return sources.map(toResponse);
  }

  async findOne(userId: string, id: string) {
    const source = await this.prisma.dataSource.findFirst({
      where: { id, workspace: { userId } },
      include: withRelations,
    });
    if (!source) throw new NotFoundException('Data source not found.');
    return toResponse(source);
  }

  async update(userId: string, id: string, dto: UpdateDataSourceDto) {
    const details = await this.loadDetails(userId, id);
    const { transformations, fields, refreshMinutes, ...rest } = dto;
    await storageWrite(this.prisma, userId, async (tx) => {
      await tx.dataSource.update({
        where: { id },
        data: {
          ...rest,
          ...(fields && { fieldsSchema: fields }),
          ...(refreshMinutes !== undefined && {
            connectionDetails: { ...details, refreshMinutes },
          }),
        },
      });
      if (!transformations) return;
      await tx.transformation.deleteMany({ where: { dataSourceId: id } });
      await tx.transformation.createMany({
        data: transformations.map((t, order) => ({
          dataSourceId: id,
          order,
          type: t.type,
          payload: t.payload ?? {},
        })),
      });
    });
    return this.findOne(userId, id);
  }

  /** What a refresh fetches. Built from the stored details, so a key only goes where it was saved for. */
  async getRequest(
    userId: string,
    id: string,
    page?: unknown,
  ): Promise<SafeRequest> {
    const { baseUrl, authMethod, apiHeader, apiKey } = await this.loadDetails(
      userId,
      id,
    );
    const headers: Record<string, string> = {};
    if (authMethod === 'api_key' || authMethod === 'bearer') {
      const key = readKey(apiKey);
      if (!key)
        throw new BadRequestException(
          'The saved key can no longer be read. Connect this address again and enter the key.',
        );
      if (authMethod === 'bearer') headers.Authorization = `Bearer ${key}`;
      else if (apiHeader) headers[apiHeader] = key;
    }
    if (page === undefined) return { url: baseUrl ?? '', headers };
    // The browser reads which page comes next, but may not send the key to another site
    if (
      typeof page !== 'string' ||
      !URL.canParse(page) ||
      new URL(page).origin !== new URL(baseUrl ?? '').origin
    )
      throw new BadRequestException(
        'The next page is not on the site of this data source.',
      );
    return { url: page, headers };
  }

  async remove(userId: string, id: string) {
    await this.assertOwner(userId, id);
    await this.prisma.$transaction([
      this.prisma.relationship.deleteMany({
        where: { OR: [{ sourceAId: id }, { sourceBId: id }] },
      }),
      this.prisma.dataSource.delete({ where: { id } }),
    ]);
  }

  async saveContent(
    userId: string,
    id: string,
    bytes: Buffer,
    rowCount: number,
  ) {
    await this.assertOwner(userId, id);
    await assertGzippedJsonArray(bytes);

    const data = { encoding: 'gzip', rowCount, byteSize: bytes.length };
    // Waits before it takes one of the few database connections
    await inTurn('dataset', () =>
      storageWrite(this.prisma, userId, async (tx, used) => {
        const old = await tx.dataSourceContent.findUnique({
          where: { dataSourceId: id },
          select: { byteSize: true },
        });
        assertFits(used, used - (old?.byteSize ?? 0) + bytes.length);
        // Put together in a temporary table: appending to the row would rewrite it for every piece
        await tx.$executeRaw`CREATE TEMP TABLE dataset_piece (n int, piece bytea) ON COMMIT DROP`;
        for (let at = 0; at < bytes.length; at += this.pieceBytes) {
          const piece = bytes.subarray(at, at + this.pieceBytes);
          await tx.$executeRaw`INSERT INTO dataset_piece VALUES (${at}::int, ${piece})`;
        }
        await tx.dataSourceContent.upsert({
          where: { dataSourceId: id },
          create: { dataSourceId: id, bytes: new Uint8Array(), ...data },
          update: data,
        });
        await tx.$executeRaw`
          UPDATE "DataSourceContent"
          SET bytes = (SELECT string_agg(piece, ''::bytea ORDER BY n) FROM dataset_piece)
          WHERE "dataSourceId" = ${id}`;
        await tx.dataSource.update({
          where: { id },
          data: { lastSyncedAt: new Date(), status: 'connected' },
        });
      }),
    );
    return this.findOne(userId, id);
  }

  /** Version tag only, so an unchanged dataset costs one tiny query and no bandwidth. */
  async getContentVersion(userId: string, id: string) {
    await this.assertOwner(userId, id);
    const content = await this.prisma.dataSourceContent.findUnique({
      where: { dataSourceId: id },
      select: { updatedAt: true },
    });
    return content ? `"${id}-${content.updatedAt.getTime()}"` : null;
  }

  /** One snapshot for all pieces, so a save in between cannot mix old and new bytes. */
  getContent(id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const { encoding } = await tx.dataSourceContent.findUniqueOrThrow({
          where: { dataSourceId: id },
          select: { encoding: true },
        });
        const pieces: Uint8Array[] = [];
        let last: Uint8Array;
        do {
          const from = pieces.length * this.pieceBytes + 1;
          [{ piece: last }] = await tx.$queryRaw<{ piece: Uint8Array }[]>`
            SELECT substring(bytes FROM ${from}::int FOR ${this.pieceBytes}::int) AS piece
            FROM "DataSourceContent" WHERE "dataSourceId" = ${id}`;
          pieces.push(last);
        } while (last.length === this.pieceBytes);
        return { encoding, bytes: Buffer.concat(pieces) };
      },
      { ...SLOW, isolationLevel: 'RepeatableRead' },
    );
  }

  /** Also encrypts a key that was saved before keys were encrypted. */
  private async loadDetails(
    userId: string,
    id: string,
  ): Promise<ConnectionDetailsDto> {
    const source = await this.prisma.dataSource.findFirst({
      where: { id, workspace: { userId } },
      select: { connectionDetails: true },
    });
    if (!source) throw new NotFoundException('Data source not found.');
    const details = (source.connectionDetails ?? {}) as ConnectionDetailsDto;
    if (!details.apiKey || isEncrypted(details.apiKey)) return details;
    const connectionDetails = {
      ...details,
      apiKey: encryptSecret(details.apiKey),
    };
    await this.prisma.dataSource.update({
      where: { id },
      data: { connectionDetails },
    });
    return connectionDetails;
  }

  private async assertOwner(userId: string, id: string) {
    const found = await this.prisma.dataSource.count({
      where: { id, workspace: { userId } },
    });
    if (!found) throw new NotFoundException('Data source not found.');
  }
}
