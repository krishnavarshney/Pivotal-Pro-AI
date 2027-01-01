import { ImportedTable, readFile } from './importData';

/** Files up to here are read in well under half a second. A larger one would freeze the page, so a worker reads it. */
const LARGE_FILE = 5 * 1024 * 1024;

/** Reads a file someone picked. */
export const openFile = (file: File): Promise<ImportedTable> => {
    if (file.size <= LARGE_FILE) return readFile(file);
    const worker = new Worker(new URL('./openFile.worker.ts', import.meta.url), { type: 'module' });
    return new Promise<ImportedTable>((resolve, reject) => {
        worker.postMessage(file);
        worker.onmessage = ({ data }: MessageEvent<{ table: ImportedTable } | { error: string }>) => ('table' in data ? resolve(data.table) : reject(new Error(data.error)));
        // The worker itself did not start
        worker.onerror = () => resolve(readFile(file));
    }).finally(() => worker.terminate());
};
