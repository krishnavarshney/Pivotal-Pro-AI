import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { createGunzip } from 'zlib';
import { mb } from './storage';

const MAX_UNCOMPRESSED_BYTES = mb('MAX_DATASET_UNCOMPRESSED_MB', 300);

/**
 * Streams through the upload without buffering the inflated data, so memory stays
 * flat on a small instance and a gzip bomb is cut off at the size limit.
 */
export async function assertGzippedJson(
  bytes: Buffer,
  brackets: '[]' | '{}',
): Promise<void> {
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
  if (String.fromCharCode(first, last) !== brackets)
    throw new BadRequestException(
      brackets === '[]'
        ? 'Dataset must be a JSON array of rows.'
        : 'This is not a page to share.',
    );
}
