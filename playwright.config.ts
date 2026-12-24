import { defineConfig } from '@playwright/test';
import { randomUUID } from 'crypto';

export default defineConfig({
    testDir: 'e2e',
    timeout: 60_000,
    use: { baseURL: 'http://localhost:3200', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
    // Tests the built app, the way it is hosted. Needs DATABASE_URL and npm run build.
    webServer: { command: 'npm start', url: 'http://localhost:3200/api/health', env: { PORT: '3200', AUTH_RATE_LIMIT_PER_MINUTE: '100', JWT_SECRET: process.env.JWT_SECRET || randomUUID() } },
});
