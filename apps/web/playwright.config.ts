import { defineConfig } from '@playwright/test';
import { requiredEnv } from './e2e/fixtures';

const databaseUrl = requiredEnv('TEST_DATABASE_URL');
requiredEnv('E2E_PASSWORD');

const parsed = new URL(databaseUrl);
const databaseName = parsed.pathname.replace(/^\//, '').split('?')[0];
if (
  parsed.hostname !== 'localhost' ||
  parsed.port !== '5433' ||
  databaseName !== 'hemavault_test'
) {
  throw new Error('Playwright tests require TEST_DATABASE_URL=localhost:5433/hemavault_test');
}

const apiEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  DIRECT_URL: databaseUrl,
  TEST_DATABASE_URL: databaseUrl,
  COOKIE_SECURE: 'false',
  API_PORT: '3000',
  WEB_ORIGIN: 'http://localhost:5173',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  // The terminal journeys drive real API transactions (including Argon2 session
  // setup and multi-step inventory operations). The Playwright default of 30s
  // is too short on a loaded machine; 120s keeps the assertions intact.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: '../../.tmp/playwright-results',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    browserName: 'chromium',
    viewport: { width: 1280, height: 800 },
  },
  webServer: [
    {
      command:
        'npm run build --workspace @blood-ops/api && npm run start:prod --workspace @blood-ops/api',
      url: 'http://localhost:3000/health/live',
      reuseExistingServer: true,
      timeout: 180_000,
      env: apiEnv,
    },
    {
      command: 'npm run dev --workspace @blood-ops/web',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 180_000,
      env: { VITE_API_ORIGIN: 'http://localhost:3000' },
    },
  ],
});
