import { PayloadTooLargeException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@prisma/client';

export const mb = (name: string, fallback: number) =>
  (Number(process.env[name]) || fallback) * 1024 * 1024;

const MAX_USER_BYTES = mb('MAX_STORAGE_MB_PER_USER', 25);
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

/**
 * Bytes in the database. Measured per column: pg_column_size of a whole row would unpack it.
 * Names are left out, so renaming always works.
 */
async function measure(tx: Prisma.TransactionClient, userId: string) {
  const [{ bytes }] = await tx.$queryRaw<{ bytes: number }[]>`
    WITH w AS (SELECT * FROM "Workspace" WHERE "userId" = ${userId}),
      p AS (SELECT p.* FROM "Page" p JOIN w ON p."workspaceId" = w.id),
      d AS (SELECT d.* FROM "DataSource" d JOIN w ON d."workspaceId" = w.id),
      sizes AS (
        SELECT pg_column_size("aiConfig") AS size FROM "User" WHERE id = ${userId}
        UNION ALL SELECT ${ROW_BYTES}::int + pg_column_size(settings) FROM w
        UNION ALL SELECT ${ROW_BYTES}::int + pg_column_size(layouts) + pg_column_size(configuration)
          + pg_column_size("widgetsData") + pg_column_size("globalFilters") FROM p
        UNION ALL SELECT ${ROW_BYTES}::int + pg_column_size(x.layouts) + pg_column_size(x.configuration)
          + pg_column_size(x."widgetsData") FROM "Widget" x JOIN p ON x."pageId" = p.id
        UNION ALL SELECT ${ROW_BYTES}::int + pg_column_size(x.pages) + COALESCE(pg_column_size(x.description), 0)
          FROM "Story" x JOIN w ON x."workspaceId" = w.id
        UNION ALL SELECT ${ROW_BYTES}::int + pg_column_size("fieldsSchema")
          + COALESCE(pg_column_size("connectionDetails"), 0) FROM d
        UNION ALL SELECT ${ROW_BYTES}::int + pg_column_size(x.type) + pg_column_size(x.payload)
          FROM "Transformation" x JOIN d ON x."dataSourceId" = d.id
        UNION ALL SELECT x."byteSize" FROM "DataSourceContent" x JOIN d ON x."dataSourceId" = d.id
      )
    SELECT COALESCE(sum(size), 0)::float8 AS bytes FROM sizes`;
  return bytes;
}

const queues = new Map<string, Promise<unknown>>();

/** Writes of one account wait here, not in the database, where each would hold one of the few connections. */
function inTurn<T>(userId: string, run: () => Promise<T>): Promise<T> {
  const turn = (queues.get(userId) ?? Promise.resolve()).then(run, run);
  queues.set(userId, turn);
  const leave = () => {
    if (queues.get(userId) === turn) queues.delete(userId);
  };
  turn.then(leave, leave);
  return turn;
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
    prisma.$transaction(
      async (tx) => {
        // Also holds with a second server, as during a deploy. New rows that point to the user are not blocked.
        await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
        const used = await measure(tx, userId);
        const result = await write(tx, used);
        assertFits(used, await measure(tx, userId));
        return result;
      },
      // The defaults of 2 and 5 seconds are too short for a big upload to a small database
      { maxWait: 10_000, timeout: 60_000 },
    ),
  );
}
