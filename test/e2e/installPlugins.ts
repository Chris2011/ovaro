import { expect, type Page } from '@playwright/test';

/** Installs plugin packages from the app's catalog (More › Plugins › Available), the way a user does: look, then yes. */
export async function installPlugins(page: Page, ids: string[]): Promise<void> {
  await page.goto('/plugins');
  await page.getByTestId('tab-available').click();
  for (const id of ids) {
    await page.getByTestId(`catalog-${id}`).click();
    await page.getByTestId('plugin-consent-install').click();
    await expect(page.getByTestId(`catalog-${id}`)).toHaveText('Installed');
  }
}
