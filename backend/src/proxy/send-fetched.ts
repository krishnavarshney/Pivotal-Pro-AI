import { BadGatewayException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { safeFetch, type SafeRequest } from './safe-fetch';

/** For every route that fetches an address of a user. An API with many pages takes one request for each, up to 100. */
export const FETCH_LIMIT = { default: { limit: 240, ttl: 60_000 } };

const logger = new Logger('Proxy');

/** Fetches an address and passes the answer on as it is. */
export async function sendFetched(request: SafeRequest, res: Response) {
  let result: Awaited<ReturnType<typeof safeFetch>>;
  try {
    result = await safeFetch(request);
  } catch (error) {
    logger.warn(`Proxy request failed: ${(error as Error).message}`);
    throw new BadGatewayException(
      `Could not reach the API: ${(error as Error).message}`,
    );
  }
  if (result.status === 429)
    throw new BadGatewayException(
      'The API got too many requests and refuses more for now (status 429). Try again later.',
    );
  if (result.status >= 400)
    throw new BadGatewayException(
      `The API responded with status ${result.status}.`,
    );
  if (result.nextPage) res.setHeader('x-next-page', result.nextPage);
  // Fixed type: upstream HTML must never render on our origin.
  res.type('application/json').send(result.body);
}
