import { PayloadTooLargeException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@prisma/client';

export const mb = (name: string, fallback: number) =>
  (Number(process.env[name]) || fallback) * 1024 * 1024;

export const MAX_USER_BYTES = mb('MAX_STORAGE_MB_PER_USER', 25);
/** Stands for the ids, names and index entries of a row, so many tiny rows count too. */
const ROW_BYTES = 1024;

/** Throws when a write takes the account past its limit. One that does not grow it always passes. */
export function assertFits(before: number, after: number) {
  if (after <= MAX_USER_BYTES || after <= before) return;
  // Moving a chart may add a few bytes. That still works a little past the limit. A new row is never this small.
  if (after - before < ROW_BYTES && after <= MAX_USER_BYTES * 1.1) return;
  throw new PayloadTooLargeException(
    `This would exceed your ${MAX_USER_BYTES / 1024 / 1024} MB storage limit. Remove a data source, page or story and try again.`,
  );
}

export type StoragePart = 'data' | 'pages' | 'stories' | 'settings';

/**
 * Bytes in the database, by what they belong to. Measured per column: pg_column_size of a whole row would unpack it.
 * Names are left out, so renaming always works.
 */
export async function measureParts(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<Record<StoragePart, number>> {
  const rows = await tx.$queryRaw<{ part: StoragePart; bytes: number }[]>`
    WITH w AS (SELECT * FROM "Workspace" WHERE "userId" = ${userId}),
      p AS (SELECT p.* FROM "Page" p JOIN w ON p."workspaceId" = w.id),
      d AS (SELECT d.* FROM "DataSource" d JOIN w ON d."workspaceId" = w.id),
      sizes AS (
        SELECT 'settings' AS part, pg_column_size("aiConfig") AS size FROM "User" WHERE id = ${userId}
        UNION ALL SELECT 'settings', ${ROW_BYTES}::int + pg_column_size(settings) FROM w
        UNION ALL SELECT 'pages', ${ROW_BYTES}::int + pg_column_size(layouts) + pg_column_size(configuration)
          + pg_column_size("widgetsData") + pg_column_size("globalFilters") FROM p
        UNION ALL SELECT 'pages', ${ROW_BYTES}::int + pg_column_size(x.layouts) + pg_column_size(x.configuration)
          + pg_column_size(x."widgetsData") FROM "Widget" x JOIN p ON x."pageId" = p.id
        UNION ALL SELECT 'pages', ${ROW_BYTES}::int + x."byteSize" FROM "PageShare" x JOIN p ON x."pageId" = p.id
        UNION ALL SELECT 'stories', ${ROW_BYTES}::int + pg_column_size(x.pages) + COALESCE(pg_column_size(x.description), 0)
          FROM "Story" x JOIN w ON x."workspaceId" = w.id
        UNION ALL SELECT 'data', ${ROW_BYTES}::int + pg_column_size("fieldsSchema")
          + COALESCE(pg_column_size("connectionDetails"), 0) FROM d
        UNION ALL SELECT 'data', ${ROW_BYTES}::int + pg_column_size(x.type) + pg_column_size(x.payload)
          FROM "Transformation" x JOIN d ON x."dataSourceId" = d.id
        UNION ALL SELECT 'data', x."byteSize" FROM "DataSourceContent" x JOIN d ON x."dataSourceId" = d.id
      )
    SELECT part, sum(size)::float8 AS bytes FROM sizes GROUP BY part`;
  return {
    data: 0,
    pages: 0,
    stories: 0,
    settings: 0,
    ...Object.fromEntries(rows.map(({ part, bytes }) => [part, bytes])),
  };
}

async function measure(tx: Prisma.TransactionClient, userId: string) {
  const parts = await measureParts(tx, userId);
  return Object.values(parts).reduce((sum, bytes) => sum + bytes, 0);
}

/** A large dataset takes about 40 calls. This leaves room for a slow line to a hosted database. */
export const SLOW = { maxWait: 20_000, timeout: 120_000 };

const queues = new Map<string, Promise<unknown>>();

/**
 * Runs one after the other per key. Waiting happens here, not in the database, where each would hold one of the few connections.
 * A failed run does not stop the next, nor does one on a dead connection: Prisma's timeout only counts once a running query returns.
 */
export function inTurn<T>(key: string, run: () => Promise<T>): Promise<T> {
  const before = queues.get(key) ?? Promise.resolve();
  const result = before.then(run);
  const free = before.then(
    () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, SLOW.maxWait + SLOW.timeout);
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        result.then(done, done);
      }),
  );
  queues.set(key, free);
  void free.then(() => {
    if (queues.get(key) === free) queues.delete(key);
  });
  return result;
}

/**
 * Every write of content a user can make bigger goes through this. Past the limit it answers 413 and keeps nothing.
 * `write` also gets the bytes in use, to refuse a big upload with `assertFits` before writing it.
 */
export function storageWrite<T>(
  prisma: PrismaClient,
  userId: string,
  write: (tx: Prisma.TransactionClient, used: number) => Promise<T>,
): Promise<T> {
  return inTurn(userId, () =>
    prisma.$transaction(async (tx) => {
      // Also holds with a second server, as during a deploy. New rows that point to the user are not blocked.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
      const used = await measure(tx, userId);
      const result = await write(tx, used);
      assertFits(used, await measure(tx, userId));
      return result;
    }, SLOW),
  );
}
