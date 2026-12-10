import { defineConfig, devices } from '@playwright/test';

/**
 * Screenshots for the README, the wiki, the plugins' pages and the plugin portal (`npm run screenshots`): the
 * production build served by the Ovaro server (PostgreSQL: OVARO_TEST_DATABASE_URL, as for the browser tests), light
 * theme, English, with the sample workspace of `src/demo/sampleWorkspace.ts`. Pictures land in `docs/screenshots/`.
 */
const PORT = 5297;
const DATABASE_URL = process.env.OVARO_TEST_DATABASE_URL ?? 'postgres://ovaro:ovaro@localhost:5432/ovaro_test';

export default defineConfig({
  testDir: 'test/screenshots',
  workers: 1,
  timeout: 120_000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PW_CHANNEL ?? 'chrome',
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    colorScheme: 'light',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: `node scripts/build-plugins.mjs && npx vite build --outDir dist-shots && node server/main.ts`,
    env: {
      DATABASE_URL,
      OVARO_PORT: String(PORT),
      OVARO_STATIC: 'dist-shots',
      OVARO_DEV_LOGIN: '1',
      OVARO_FILES_DIR: 'test-files',
      OVARO_PUBLIC_URL: `http://localhost:${PORT}`,
    },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
