import { readFile } from './importData';

self.onmessage = async ({ data }: MessageEvent<File>) => {
    try {
        self.postMessage({ table: await readFile(data) });
    } catch (error) {
        self.postMessage({ error: (error as Error).message });
    }
};
