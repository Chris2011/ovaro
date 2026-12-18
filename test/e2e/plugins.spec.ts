import { expect, test } from './fixtures';
import { installPlugins } from './installPlugins';

/**
 * Every page a plugin (or the core) adds, opened once: it shows its content and throws no error (plugins off by
 * default, like the remote API, are left out). The installable plugins with a page are installed first.
 */
const INSTALLED = ['goals', 'reporting', 'workload', 'time-tracking', 'forms', 'pages', 'tables', 'asana-sync', 'issue-sync'];
const PAGES = [
  '/home',
  '/my-tasks',
  '/projects',
  '/inbox',
  '/messages',
  '/goals',
  '/portfolios',
  '/reporting',
  '/workload',
  '/time-tracking',
  '/rules',
  '/forms',
  '/templates',
  '/templates/fields',
  '/templates/bundles',
  '/pages',
  '/tables',
  '/people',
  '/data',
  '/plugins',
  '/settings',
  '/faq',
  '/asana-sync',
  '/issue-sync',
  '/ai-assistant',
];

test('every page opens without errors', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await installPlugins(page, INSTALLED);
  await page.goto('/home');
  await expect(page.locator('#main')).toBeVisible();
  for (const path of PAGES) {
    await page.evaluate((p) => {
      const app = (
        document.querySelector('#app') as unknown as {
          __vue_app__: { config: { globalProperties: { $router: { push(p: string): Promise<unknown> } } } };
        }
      ).__vue_app__;
      return app.config.globalProperties.$router.push(p);
    }, path);
    await expect(page.locator('#main'), path).not.toBeEmpty();
    await expect(page.getByText('Page not found'), path).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('a repository becomes a project; its webhook signal on the Ovaro server syncs it at once', async ({ page }) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  let issueCalls = 0;
  await page.route('https://api.github.com/**', (route) => {
    const url = route.request().url();
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cors });
    }
    issueCalls += url.includes('/issues?') ? 1 : 0;
    const json = url.includes('/user/repos')
      ? [{ full_name: 'acme/app', html_url: 'https://github.com/acme/app', has_issues: true }]
      : url.includes('/issues?')
        ? [{ number: 1, title: 'Fix login', body: '', state: 'open', html_url: 'https://github.com/acme/app/issues/1', labels: [] }]
        : [];
    return route.fulfill({ json, headers: cors });
  });
  await installPlugins(page, ['issue-sync']);
  await page.goto('/issue-sync');
  await page.getByLabel('Token', { exact: true }).fill('test-token');
  await page.getByRole('button', { name: 'Connect' }).click();
  await page.getByRole('button', { name: 'Bring to Ovaro' }).first().click();
  await expect(page.getByText('acme/app').first()).toBeVisible();
  await page.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\//);
  await expect(page.getByRole('textbox', { name: 'Task name' }).first()).toHaveValue('Fix login');

  // "#gh" in a comment offers the issues of GitHub, grouped by project; picking one links it
  await page.getByTestId('list-row').first().hover();
  await page
    .getByTestId('list-row')
    .first()
    .getByRole('button', { name: /Details/ })
    .click();
  const comment = page.getByTestId('comment-input').getByRole('textbox');
  await comment.pressSequentially('see #gh');
  await expect(page.getByRole('option', { name: 'Fix login' })).toBeVisible();
  await comment.press('Enter');
  await expect(comment).toHaveValue('see [acme/app#1 Fix login](https://github.com/acme/app/issues/1) ');
  await page.getByTestId('pane-close').click();

  // in the app, not a reload: the workspace is saved a moment later
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('link', { name: 'GitHub, GitLab & co.' }).click();
  await page.getByRole('button', { name: 'Instant updates' }).click();
  await page.getByRole('button', { name: 'Turn on' }).click();
  const hookUrl = page.getByTestId('issue-sync-hook-url');
  await expect(hookUrl).toHaveValue(/^http:\/\/localhost:\d+\/hooks\/[0-9a-f]{64}$/);
  // the service calls the webhook on the Ovaro server; the server tells this browser, which syncs
  // the browser listens a moment after the hook is on; one signal, then the sync follows (2 s later)
  await page.waitForTimeout(1000);
  const before = issueCalls;
  expect((await page.request.post(await hookUrl.inputValue(), { data: {} })).status()).toBe(202);
  await expect.poll(() => issueCalls, { timeout: 10_000 }).toBeGreaterThan(before);
});

test('a link of the plugin portal fills in the address; a catalog plugin installs after the user saw what it asks for', async ({
  page,
}) => {
  await page.goto('/plugins?install=https%3A%2F%2Fplugins.example.test%2Fhello.js');
  await expect(page.getByLabel('Plugin URL')).toHaveValue('https://plugins.example.test/hello.js');
  // first what it says about itself (its manifest.json); its code loads only after the yes
  await page.getByTestId('catalog-more-formats').click();
  const consent = page.getByTestId('plugin-consent');
  await expect(consent.getByRole('heading', { name: 'Install “More formats”?' })).toBeVisible();
  await expect(consent.getByTestId('plugin-permissions')).toHaveText('No special rights.');
  const code = page.waitForRequest((r) => r.url().endsWith('/plugins/more-formats/plugin.js'));
  await consent.getByTestId('plugin-consent-install').click();
  await code;
  await expect(page.getByTestId('catalog-more-formats')).toHaveText('Installed');
});

test('a Miro board shows as a project tab: the server allows its frame, other links are refused', async ({ page }) => {
  await page.route('https://miro.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>The board</p>' }));
  await installPlugins(page, ['miro']);
  await page.goto('/home');
  await page.getByTestId('sidebar-new-project').click();
  await page.getByTestId('new-project-name').fill('Whiteboard');
  await page.getByTestId('new-project-create').click();
  await page.getByTestId('add-tab').click();
  await page.getByRole('button', { name: 'Miro board' }).click();
  await page.locator('a[href$="/miro"]').click();
  await page.getByTestId('miro-link').fill('https://example.test/app/board/abc=/');
  await page.getByTestId('miro-show').click();
  await expect(page.getByRole('alert')).toContainText('no link of a Miro board');
  await page.getByTestId('miro-link').fill('https://miro.com/app/board/o9J_kkQxX78=/?share_link_id=1');
  await page.getByTestId('miro-show').click();
  await expect(page.getByTestId('miro-frame')).toHaveAttribute('src', 'https://miro.com/app/live-embed/o9J_kkQxX78=/?autoplay=true');
  await expect(page.frameLocator('[data-testid=miro-frame]').getByText('The board')).toBeVisible();
});

test('a webhook gets a signed call when a task is completed', async ({ page }) => {
  const calls: { event: string; signature: string; body: { event: string; task?: { name: string } } }[] = [];
  await page.route('https://hooks.example.test/**', async (route) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cors });
    }
    const headers = route.request().headers();
    calls.push({ event: headers['x-ovaro-event']!, signature: headers['x-ovaro-signature'] ?? '', body: route.request().postDataJSON() });
    return route.fulfill({ status: 204, headers: cors });
  });
  await installPlugins(page, ['webhooks']);
  await page.goto('/webhooks');
  await page.getByTestId('webhook-url').fill('https://hooks.example.test/ovaro');
  await page.getByTestId('webhook-secret').fill('s3cret');
  await page.getByTestId('webhook-add').click();
  await expect(page.getByTestId('webhook')).toHaveCount(1);
  await page.getByTestId('webhook-test').click();
  await expect.poll(() => calls.map((c) => c.event)).toContain('ping');

  // a task created and completed in My tasks: the webhook listens to both (the default choice); the created call waits for the name
  type AppElement = { __vue_app__: { config: { globalProperties: { $router: { push(p: string): Promise<unknown> } } } } };
  await page.evaluate(() =>
    (document.querySelector('#app') as unknown as AppElement).__vue_app__.config.globalProperties.$router.push('/my-tasks'),
  );
  await page.getByRole('button', { name: 'Add task' }).first().click();
  await page.keyboard.type('Call the printer');
  await page.keyboard.press('Enter');
  await expect.poll(() => calls.find((c) => c.event === 'task.created')?.body.task?.name).toBe('Call the printer');
  await page
    .getByRole('row', { name: /Call the printer/ })
    .getByRole('button', { name: 'Mark complete' })
    .click();
  await expect.poll(() => calls.find((c) => c.event === 'task.completed')?.body.task?.name).toBe('Call the printer');
  expect(calls.find((c) => c.event === 'task.completed')!.signature).toMatch(/^sha256=[0-9a-f]{64}$/);
});

test('an Asana backup opens again: without its plugin Ovaro says which one it needs, with it the projects come in', async ({ page }) => {
  const backup = {
    app: 'asana',
    format: 'ovaro-asana-backup',
    version: 2,
    user: { gid: 'ME', name: 'Me', email: 'me@example.org' },
    projects: [
      {
        project: { gid: 'P1', name: 'Restored from Asana' },
        sections: [{ gid: 'S1', name: 'To do' }],
        tasks: [
          { gid: 'T1', name: 'Backup task', completed: false, memberships: [{ project: { gid: 'P1' }, section: { gid: 'S1' } }] },
          { gid: 'T2', name: 'Backup subtask', completed: false, parent: { gid: 'T1' }, memberships: [] },
        ],
        stories: {},
      },
    ],
  };
  const file = {
    name: 'asana-backup-Team-2026-12-08.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup, null, 2)),
  };
  const open = async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'JSON (tasks)', exact: true }).click();
    await (await chooser).setFiles(file);
  };
  await page.goto('/data');
  await open();
  await expect(page.getByTestId('toast').filter({ hasText: 'More › Plugins › Available' })).toBeVisible();

  await installPlugins(page, ['asana-sync']);
  await page.goto('/data');
  await open();
  await expect(page.getByTestId('project-name')).toHaveValue('Restored from Asana');
  await expect(page.getByTestId('list-row').getByRole('textbox')).toHaveValue('Backup task');
});
