import { test as base } from '@playwright/test';

export { expect, type Page } from '@playwright/test';

/**
 * Every test signs in as a new account with the development sign-in (OVARO_DEV_LOGIN=1), so it starts with its own
 * empty workspace on the shared test server (ADR-010).
 */
export const test = base.extend({
  page: async ({ page }, use, testInfo) => {
    const email = `${testInfo.testId}-${testInfo.repeatEachIndex}-${testInfo.retry}-${Date.now()}@test.dev`;
    const res = await page.request.post('/auth/dev-login', { data: { email, name: 'Me' } });
    if (!res.ok()) {
      throw new Error(`dev sign-in failed: ${res.status()}`);
    }
    await use(page);
  },
});
