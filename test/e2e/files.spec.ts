import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** A 2×2 PNG, and a file larger than the 2 MB a workspace document took. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
);
const VIDEO = Buffer.alloc(3 * 1024 * 1024, 7);

/** The attachments of the open workspace as the server has them. */
const attachments = (page: Page) =>
  page.evaluate(async () => {
    const list = (await (await fetch('/api/workspaces')).json()) as { id: string }[];
    const { doc } = (await (await fetch(`/api/workspaces/${list[0]!.id}`)).json()) as {
      doc: { attachments: Record<string, { name: string; url: string; size: number }> };
    };
    return Object.values(doc.attachments);
  });
const pictureShows = (page: Page) =>
  page
    .getByTestId('task-attachments')
    .locator('img')
    .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 2);

test('files of any size go to the file storage, only their address to the workspace; a backup brings them along', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/home');
  await page.getByTestId('sidebar-new-project').click();
  await page.getByTestId('new-project-name').fill('Files project');
  await page.getByTestId('new-project-create').click();
  await page.getByTestId('view-add-task').click();
  const name = page.getByTestId('list-row').first().getByRole('textbox');
  await name.fill('With files');
  await name.press('Escape');
  const openTask = async () => {
    await page.getByTestId('list-row').first().hover();
    await page
      .getByTestId('list-row')
      .first()
      .getByRole('button', { name: /Details/ })
      .click();
  };
  await openTask();

  const files = page.getByTestId('task-attachments');
  const chooser = page.waitForEvent('filechooser');
  await files.getByRole('button', { name: 'Attach files' }).click();
  await (
    await chooser
  ).setFiles([
    { name: 'poster.png', mimeType: 'image/png', buffer: PNG },
    { name: 'film.mp4', mimeType: 'video/mp4', buffer: VIDEO },
    { name: 'Angebot (März).pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') },
  ]);
  await expect(files.getByText('Angebot (März).pdf')).toBeVisible({ timeout: 60_000 });
  await expect(files.getByText('3 MB')).toBeVisible();
  await expect.poll(() => pictureShows(page)).toBe(true);

  await expect.poll(async () => (await attachments(page)).length).toBe(3);
  for (const a of await attachments(page)) {
    expect(a.url).toMatch(/^\/api\/workspaces\/[\w-]+\/files\/[\w-]{36}$/);
  }
  const download = page.waitForEvent('download');
  await files.getByRole('link', { name: 'Download Angebot' }).click();
  expect((await download).suggestedFilename()).toBe('Angebot (März).pdf');

  // still there after a reload, also in the project's Files tab
  await page.reload();
  await expect.poll(() => pictureShows(page)).toBe(true);
  await page.getByTestId('pane-close').click();
  await page.getByTestId('tab-files').click();
  await expect(page.getByRole('button', { name: /Open the task of/ })).toHaveCount(3);

  // the backup holds the files, and the workspace made of it has its own copies
  await page.goto('/data');
  const saved = page.waitForEvent('download');
  await page.getByTestId('export-all').click();
  const path = await (await saved).path();
  const backup = JSON.parse(await readFile(path, 'utf8')) as { attachments: Record<string, { url: string }> };
  expect(Object.values(backup.attachments).every((a) => a.url.startsWith('data:'))).toBe(true);
  const before = (await attachments(page)).map((a) => a.url);
  const open = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open a backup as a new workspace' }).click();
  await (await open).setFiles({ name: 'backup.ovaro', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page).toHaveURL(/home/, { timeout: 60_000 });
  await expect.poll(async () => (await attachments(page)).filter((a) => a.url).length, { timeout: 60_000 }).toBe(3);
  const after = await attachments(page);
  expect(after.some((a) => before.includes(a.url))).toBe(false);
  const size = await page.evaluate(async (url) => (await (await fetch(url)).blob()).size, after.find((a) => a.name === 'film.mp4')!.url);
  expect(size).toBe(VIDEO.length);
});
