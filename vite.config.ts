import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    server: { proxy: { '/api': 'http://localhost:3000' } },
    // Every heavy library already loads on demand; the largest is the chart engine
    build: { chunkSizeWarningLimit: 1000 },
    test: { include: ['src/**/*.test.ts'] },
});
