import { expect, test, type Page } from '@playwright/test';
import { installPlugins } from './installPlugins';

/** Flows through plugins in the real UI: a rule that acts on its own, and board rows. */

type AppElement = { __vue_app__: { config: { globalProperties: { $router: { push(p: string): Promise<unknown> } } } } };

/** In-app navigation: a reload right after a change could come before the autosave. */
const go = (page: Page, path: string) =>
  page.evaluate((p) => (document.querySelector('#app') as unknown as AppElement).__vue_app__.config.globalProperties.$router.push(p), path);

async function newProject(page: Page, name: string): Promise<string> {
  await page.goto('/home');
  await page.getByTestId('sidebar-new-project').click();
  await page.getByTestId('new-project-name').fill(name);
  await page.getByTestId('new-project-create').click();
  await expect(page.getByTestId('project-name')).toHaveValue(name);
  return new URL(page.url()).pathname.replace(/\/list$/, '');
}

test('a rule completes every new task of its project', async ({ page }) => {
  const path = await newProject(page, 'Rule project');
  await go(page, '/rules');
  await page.getByTestId('rules-project').selectOption({ label: 'Rule project' });
  await page.getByTestId('rules-new').click();
  const builder = page.getByTestId('rule-builder');
  await builder.getByTestId('rule-name').fill('Close at once');
  await builder.getByTestId('rule-action-add').selectOption('complete');
  await builder.getByTestId('rule-save').click();
  await expect(page.getByTestId('rule-list')).toContainText('Close at once');

  await go(page, path);
  await page.getByTestId('view-add-task').click();
  // the rule completes the new task at once: the List hides it, and the section says so
  await expect(page.getByTestId('section-hidden-done')).toHaveText('1');
});

test('board rows by assignee put new cards in the right row', async ({ page }) => {
  const path = await newProject(page, 'Board project');
  await go(page, `${path}/board`);
  await page.getByTestId('board-lanes').selectOption('assignee');
  await page.getByTestId('view-add-task').click();
  await expect(page.getByTestId('board-lane').filter({ hasText: 'No assignee' })).toContainText('1');
});

test('a timesheet is handed in, locked, and approved', async ({ page }) => {
  await installPlugins(page, ['time-tracking']);
  await page.goto('/home');
  await page.getByTestId('create-button').click();
  await page.getByTestId('create-core.task').click();
  await page.getByTestId('quick-add-input').fill('Write the report @me');
  await page.getByTestId('quick-add-create').click();
  await go(page, '/time-tracking');
  const sheet = page.getByTestId('timesheet');
  await sheet.getByRole('combobox', { name: 'Add task …' }).selectOption({ label: 'Write the report' });
  const cell = sheet.getByRole('textbox').first();
  await cell.fill('2');
  await cell.press('Tab');
  await expect(page.getByTestId('timesheet-total')).toHaveText('2 h');
  await page.getByTestId('timesheet-submit').click();
  await expect(page.getByTestId('timesheet-status')).toHaveText('Handed in');
  await expect(cell).toBeDisabled();

  await page.getByRole('tab', { name: 'Approvals' }).click();
  await page.getByTestId('timesheet-approve').click();
  await page.getByRole('tab', { name: 'Timesheet' }).click();
  await expect(page.getByTestId('timesheet-status')).toHaveText('Approved');
  await expect(page.getByTestId('timesheet-submit')).toHaveCount(0);
});
