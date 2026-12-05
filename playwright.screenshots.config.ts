import { defineConfig, devices } from '@playwright/test';

/**
 * Screenshots for the README, the wiki, the plugins' pages and the plugin portal (`npm run screenshots`): the
 * production build, light theme, English, with the sample workspace of `test/screenshots/sample.ts`. Pictures land in
 * `docs/screenshots/`.
 */
const PORT = 5297;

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
    command: `node scripts/build-plugins.mjs && npx vite build --outDir dist-shots && npx vite preview --outDir dist-shots --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
