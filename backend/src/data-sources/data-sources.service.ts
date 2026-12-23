import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createGunzip } from 'zlib';
import {
  decryptSecret,
  encryptSecret,
  isEncrypted,
  isMasked,
  maskSecret,
} from '../common/secrets';
import { PrismaService } from '../prisma/prisma.service';
import type { SafeRequest } from '../proxy/safe-fetch';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  ConnectionDetailsDto,
  CreateDataSourceDto,
  UpdateDataSourceDto,
} from './dto/data-source.dto';

const mb = (name: string, fallback: number) =>
  (Number(process.env[name]) || fallback) * 1024 * 1024;

/** Compressed size. CSV-like data usually shrinks 5-10x, so 10 MB is roughly 50-100 MB of CSV. */
export const MAX_DATASET_BYTES = mb('MAX_DATASET_MB', 10);
const MAX_USER_BYTES = mb('MAX_STORAGE_MB_PER_USER', 25);
const MAX_UNCOMPRESSED_BYTES = mb('MAX_DATASET_UNCOMPRESSED_MB', 300);

const withRelations = {
  transformations: { orderBy: { order: 'asc' } },
  content: { select: { rowCount: true, byteSize: true, updatedAt: true } },
} satisfies Prisma.DataSourceInclude;

type SourceRow = Prisma.DataSourceGetPayload<{ include: typeof withRelations }>;

/** Empty when there is no key, or when it was encrypted with another secret. */
const readKey = (stored?: string): string => {
  try {
    return decryptSecret(stored ?? '');
  } catch {
    return '';
  }
};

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
    const source = await this.prisma.dataSource.create({
      data: { ...rest, connectionDetails: details, fieldsSchema: fields },
      include: withRelations,
    });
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
    await this.loadDetails(userId, id);
    const { transformations, fields, ...rest } = dto;
    await this.prisma.$transaction(async (tx) => {
      await tx.dataSource.update({
        where: { id },
        data: { ...rest, ...(fields && { fieldsSchema: fields }) },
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
  async getRequest(userId: string, id: string): Promise<SafeRequest> {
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
    return { url: baseUrl ?? '', headers };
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

    const used = await this.prisma.dataSourceContent.aggregate({
      where: {
        dataSource: { workspace: { userId } },
        dataSourceId: { not: id },
      },
      _sum: { byteSize: true },
    });
    if ((used._sum.byteSize ?? 0) + bytes.length > MAX_USER_BYTES) {
      throw new PayloadTooLargeException(
        `This would exceed your ${MAX_USER_BYTES / 1024 / 1024} MB storage limit. Remove a data source and try again.`,
      );
    }

    // Prisma types Bytes as Uint8Array<ArrayBuffer>, while request buffers may be pooled
    const data = {
      bytes: new Uint8Array(bytes),
      encoding: 'gzip',
      rowCount,
      byteSize: bytes.length,
    };
    await this.prisma.$transaction([
      this.prisma.dataSourceContent.upsert({
        where: { dataSourceId: id },
        create: { dataSourceId: id, ...data },
        update: data,
      }),
      this.prisma.dataSource.update({
        where: { id },
        data: { lastSyncedAt: new Date(), status: 'connected' },
      }),
    ]);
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

  getContent(id: string) {
    return this.prisma.dataSourceContent.findUniqueOrThrow({
      where: { dataSourceId: id },
    });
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
