import { expect, test } from '@playwright/test';

/** A 2×2 PNG, enough for an image attachment. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
);

/** Proofing through the real UI: an image attachment gets a pinned note, which is a subtask of the task. */
test('pins a note to an image; the note is a subtask', async ({ page }) => {
  await page.goto('/home');
  await page.getByTestId('sidebar-new-project').click();
  await page.getByTestId('new-project-name').fill('Proofing project');
  await page.getByTestId('new-project-create').click();
  await page.getByTestId('view-add-task').click();
  const name = page.getByTestId('list-row').first().getByRole('textbox');
  await name.fill('Poster');
  await name.press('Escape');
  await page.getByTestId('list-row').first().hover();
  await page
    .getByTestId('list-row')
    .first()
    .getByRole('button', { name: /Details/ })
    .click();

  const files = page.getByTestId('task-attachments');
  const chooser = page.waitForEvent('filechooser');
  await files.getByRole('button', { name: 'Attach files' }).click();
  await (await chooser).setFiles({ name: 'poster.png', mimeType: 'image/png', buffer: PNG });
  await files.getByRole('button', { name: /Notes on/ }).click();
  const proofing = page.getByTestId('proofing');
  await proofing.getByTestId('proofing-image').click({ position: { x: 1, y: 1 } });
  await proofing.getByTestId('proofing-text').fill('Logo bigger');
  await proofing.getByTestId('proofing-save').click();
  await expect(proofing.getByText('Logo bigger')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page
      .getByTestId('task-pane')
      .getByRole('textbox', { name: /Logo bigger|Subtask/ })
      .first(),
  ).toBeVisible();
});
