import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests run against a development build served by the Ovaro server (ADR-010) with a real PostgreSQL – set
 * OVARO_TEST_DATABASE_URL (CI does; locally `npm run db` starts one, see CONTRIBUTING.md). Every test signs in as a
 * new account (fixtures.ts), so tests share the database but not their data.
 */
const APP = 5298;
const DATABASE_URL = process.env.OVARO_TEST_DATABASE_URL ?? 'postgres://ovaro:ovaro@localhost:5432/ovaro_test';
const chrome = { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome' };

export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  workers: process.env.CI ? undefined : 4,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  retries: process.env.CI ? 1 : 0,
  use: { trace: 'retain-on-failure', locale: 'en-US' },
  projects: [{ name: 'chrome', use: { ...chrome, baseURL: `http://localhost:${APP}` } }],
  webServer: [
    {
      command: `node scripts/build-plugins.mjs && npx vite build --mode development --outDir dist-e2e && node server/main.ts`,
      env: {
        DATABASE_URL,
        OVARO_PORT: String(APP),
        OVARO_STATIC: 'dist-e2e',
        OVARO_DEV_LOGIN: '1',
        OVARO_FILES_DIR: 'test-files',
        OVARO_PUBLIC_URL: `http://localhost:${APP}`,
      },
      url: `http://localhost:${APP}/api/health`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
