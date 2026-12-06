import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Workspace } from '@/workspace/types';
import { installPlugins } from '../e2e/installPlugins';
import { sampleWorkspace } from '@/demo/sampleWorkspace';

/** The pictures of the docs: one test opens the sample workspace and photographs page after page. */
const OUT = 'docs/screenshots';

type AppElement = { __vue_app__: { config: { globalProperties: { $router: { push(p: string): Promise<unknown> } } } } };
/** In-app navigation: the sample stays open (a reload would come before the autosave). */
const go = async (page: Page, path: string) => {
  await page.evaluate(
    (p) => (document.querySelector('#app') as unknown as AppElement).__vue_app__.config.globalProperties.$router.push(p),
    path,
  );
  await expect(page.locator('#main')).not.toBeEmpty();
  // fonts, charts and transitions settle
  await page.waitForTimeout(600);
  // Ovi's hints (a project without a status update …) would cover the pictures
  const hint = page.getByRole('button', { name: "Don't show again" });
  if (await hint.isVisible()) {
    await hint.click();
    await page.waitForTimeout(300);
  }
};
const shot = async (page: Page, name: string) => {
  // no hover effects on the pictures
  await page.mouse.move(32, 450);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};

test('screenshots', async ({ page }) => {
  const ws: Workspace = sampleWorkspace();
  const file = join(tmpdir(), 'ovaro-sample.ovaro');
  writeFileSync(file, JSON.stringify(ws));
  const projects = Object.values(ws.projects).filter((p) => p.kind === 'project' && p.name !== 'My tasks');
  const web = projects.find((p) => p.name === 'Website relaunch')!;
  const app = projects.find((p) => p.name === 'Mobile app 2.0')!;

  // the installable plugins the pictures show
  await installPlugins(page, [
    'view-timeline',
    'view-gantt',
    'view-workflow',
    'goals',
    'portfolios',
    'reporting',
    'workload',
    'time-tracking',
    'forms',
    'pages',
    'tables',
    'asana-sync',
    'issue-sync',
    'webhooks',
  ]);
  await page.goto('/data');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open a backup as a new workspace' }).click();
  await (await chooser).setFiles(file);
  await expect(page.getByText('Lumen Studio').first()).toBeVisible();
  await page
    .locator('[aria-live=polite] button')
    .first()
    .click({ timeout: 5000 })
    .catch(() => undefined);

  await go(page, `/projects/${web.id}/list`);
  await shot(page, 'hero');
  await go(page, `/projects/${web.id}/board`);
  await shot(page, 'board');
  await go(page, `/projects/${web.id}/timeline`);
  await shot(page, 'timeline');
  await go(page, `/projects/${web.id}/gantt`);
  await shot(page, 'gantt');
  await go(page, `/projects/${web.id}/calendar`);
  await shot(page, 'calendar');
  await go(page, `/projects/${web.id}/overview`);
  await shot(page, 'overview');
  for (const view of ['workflow', 'messages', 'files', 'note']) {
    await go(page, `/projects/${web.id}/${view}`);
    await shot(page, view);
  }
  await go(page, `/projects/${app.id}/dashboard`);
  await shot(page, 'dashboard');
  await go(page, '/home');
  await shot(page, 'home');
  await go(page, '/my-tasks');
  await shot(page, 'my-tasks');
  for (const path of ['inbox', 'tables', 'time-tracking', 'templates', 'faq', 'settings', 'webhooks']) {
    await go(page, `/${path}`);
    await shot(page, path);
  }
  await go(page, '/goals');
  await page.getByRole('radio', { name: 'Strategy map' }).click();
  await page.waitForTimeout(600);
  await shot(page, 'goals');
  await go(page, '/portfolios');
  await shot(page, 'portfolios');
  await go(page, '/workload');
  await shot(page, 'workload');
  await go(page, '/rules');
  await shot(page, 'rules');
  await go(page, '/forms');
  await shot(page, 'forms');
  await go(page, '/pages');
  await shot(page, 'pages');
  await go(page, '/plugins');
  await shot(page, 'plugins');
  await go(page, '/ai-assistant');
  await shot(page, 'ai-assistant');
  await go(page, '/issue-sync');
  await shot(page, 'issue-sync');
  await go(page, '/asana-sync');
  await shot(page, 'asana-sync');
  await go(page, '/team-sync');
  await shot(page, 'team-sync');
  await go(page, '/data');
  await shot(page, 'data');

  // the command bar over the list
  await go(page, `/projects/${web.id}/list`);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('> new');
  await page.waitForTimeout(400);
  await shot(page, 'command-bar');
  await page.keyboard.press('Escape');

  // a task open in its pane
  await page
    .getByRole('row', { name: /Write the product texts/ })
    .getByRole('button', { name: 'Details' })
    .click();
  await page.waitForTimeout(600);
  await shot(page, 'task');
  await page.keyboard.press('Escape');

  // dark, and on a phone
  const toggle = page.getByRole('button', { name: 'Toggle light/dark' });
  await toggle.click();
  await go(page, `/projects/${web.id}/board`);
  await shot(page, 'dark');
  await toggle.click();
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page, '/my-tasks');
  await shot(page, 'phone');
});
