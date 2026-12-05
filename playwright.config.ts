import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests run against a development build served as static files (dev-only plugins like the example stay in);
 * specs that need the dev server (remote API bridge, AI proxy) run as their own project.
 */
const APP = 5298;
// the dev server of .claude/launch.json – reused when it runs already
const DEV = 5290;
const NEEDS_DEV_SERVER = /remote\.spec\.ts$/;
const chrome = { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome' };

export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  workers: process.env.CI ? undefined : 4,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  retries: process.env.CI ? 1 : 0,
  use: { trace: 'retain-on-failure', locale: 'en-US' },
  projects: [
    { name: 'chrome', testIgnore: [NEEDS_DEV_SERVER], use: { ...chrome, baseURL: `http://localhost:${APP}` } },
    { name: 'chrome-dev', testMatch: NEEDS_DEV_SERVER, use: { ...chrome, baseURL: `http://localhost:${DEV}` } },
  ],
  webServer: [
    {
      command: `node scripts/build-plugins.mjs && npx vite build --mode development --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${APP} --strictPort`,
      url: `http://localhost:${APP}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `npm run dev -- --port ${DEV} --strictPort`,
      url: `http://localhost:${DEV}`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
