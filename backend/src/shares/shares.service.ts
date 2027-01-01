import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { assertGzippedJson } from '../common/gzipped-json';
import { assertFits, inTurn, mb, storageWrite } from '../common/storage';
import { PagesService } from '../pages/pages.service';
import { PrismaService } from '../prisma/prisma.service';

/** Smaller than a dataset: strangers can ask for it at any time, and it goes through memory in one piece. */
export const MAX_SHARE_BYTES = mb('MAX_SHARE_MB', 3);

const facts = { token: true, expiresAt: true, updatedAt: true };

@Injectable()
export class SharesService {
  constructor(
    private prisma: PrismaService,
    private pages: PagesService,
  ) {}

  async find(userId: string, pageId: string) {
    await this.pages.assertOwner(userId, pageId);
    return this.prisma.pageShare.findUnique({
      where: { pageId },
      select: facts,
    });
  }

  /** Sharing again keeps the link and replaces what it shows. */
  async save(userId: string, pageId: string, bytes: Buffer, days: number) {
    await this.pages.assertOwner(userId, pageId);
    if (bytes.length > MAX_SHARE_BYTES)
      throw new PayloadTooLargeException(
        `This page holds too much data to share: ${(bytes.length / 1024 ** 2).toFixed(1)} MB, and ${MAX_SHARE_BYTES / 1024 ** 2} MB is the most. Filter out rows while cleaning, or leave out charts with many different values.`,
      );
    await assertGzippedJson(bytes, '{}');
    const data = {
      bytes: new Uint8Array(bytes),
      byteSize: bytes.length,
      expiresAt: days ? new Date(Date.now() + days * 86_400_000) : null,
    };
    return inTurn('dataset', () =>
      storageWrite(this.prisma, userId, async (tx, used) => {
        const old = await tx.pageShare.findUnique({
          where: { pageId },
          select: { byteSize: true },
        });
        assertFits(used, used - (old?.byteSize ?? 0) + bytes.length);
        return tx.pageShare.upsert({
          where: { pageId },
          // 192 random bits, so a link cannot be guessed
          create: {
            token: randomBytes(24).toString('base64url'),
            pageId,
            ...data,
          },
          update: data,
          select: facts,
        });
      }),
    );
  }

  async remove(userId: string, pageId: string) {
    await this.pages.assertOwner(userId, pageId);
    await this.prisma.pageShare.deleteMany({ where: { pageId } });
  }

  /** The only read that asks for no account. An ended link looks like one that never was. */
  async read(token: string) {
    const share = await inTurn('share', () =>
      this.prisma.pageShare.findFirst({
        where: {
          token,
          page: { workspace: { user: { suspended: false } } },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { bytes: true },
      }),
    );
    if (!share)
      throw new NotFoundException('This link does not work any more.');
    return Buffer.from(share.bytes);
  }
}
