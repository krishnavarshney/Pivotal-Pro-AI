/** Rows travel and are stored gzipped, which is 5 to 10 times smaller for typical tables. */
export const compress = (value: unknown): Promise<Blob> =>
    new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
