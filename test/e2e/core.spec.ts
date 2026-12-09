import { expect, test } from './fixtures';

/** The main flows through the real UI: home, a new project with tasks, the task pane, the command bar, undo. */
test.describe('Ovaro core', () => {
  test('home greets on an empty first start', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByTestId('home-my-tasks')).toBeVisible();
  });

  test('create a project, add tasks with Enter, open one, comment, undo', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('sidebar-new-project').click();
    await page.getByTestId('new-project-name').fill('E2E project');
    await page.getByTestId('new-project-create').click();
    await expect(page.getByTestId('project-name')).toHaveValue('E2E project');

    await page.getByTestId('view-add-task').click();
    const first = page.getByTestId('list-row').first().getByRole('textbox');
    await first.fill('First task');
    await first.press('Enter');
    const second = page.getByTestId('list-row').nth(1).getByRole('textbox');
    await second.fill('Second task');
    await second.press('Enter');
    await expect(page.getByTestId('list-row')).toHaveCount(3);

    await page.getByTestId('list-row').first().hover();
    await page
      .getByTestId('list-row')
      .first()
      .getByRole('button', { name: /Details/ })
      .click();
    await expect(page.getByTestId('task-pane')).toBeVisible();
    await page.getByTestId('comment-input').getByRole('textbox').fill('Looks good');
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('task-pane').getByText('Looks good')).toBeVisible();

    await page.getByTestId('pane-complete').click();
    await expect(page.getByTestId('task-pane').getByText('This task is completed.')).toBeVisible();
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('task-pane').getByText('This task is completed.')).toBeHidden();
  });

  test('a task gets a number; "#" links another task, which lists where it is mentioned; it stays after a reload', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('sidebar-new-project').click();
    await page.getByTestId('new-project-name').fill('Links');
    await page.getByTestId('new-project-create').click();
    await page.getByTestId('view-add-task').click();
    const first = page.getByTestId('list-row').first().getByRole('textbox');
    await first.fill('Release notes');
    await first.press('Enter');
    const second = page.getByTestId('list-row').nth(1).getByRole('textbox');
    await second.fill('Blog post');
    await second.press('Enter');
    await expect(page.getByTestId('list-row')).toHaveCount(3);

    const open = async (row: number) => {
      await page.getByTestId('list-row').nth(row).hover();
      await page
        .getByTestId('list-row')
        .nth(row)
        .getByRole('button', { name: /Details/ })
        .click();
    };
    await open(0);
    // the server gives the number
    const number = (await page.getByTestId('pane-number').textContent())!.trim();
    expect(number).toMatch(/^#\d+$/);
    await open(1);
    await page.getByTestId('pane-description').click();
    const notes = page.getByTestId('task-pane').getByRole('textbox', { name: 'Description' });
    await notes.pressSequentially(`See ${number}`);
    await page.getByRole('option', { name: /Release notes/ }).click();
    await notes.blur();
    await expect(page.getByTestId('pane-description').getByRole('link', { name: `${number} Release notes` })).toBeVisible();

    await page.getByTestId('pane-description').getByRole('link').click();
    await expect(page.getByTestId('pane-name')).toHaveValue('Release notes');
    await expect(page.getByTestId('task-mentions')).toContainText('Blog post');
    // on the server: after a reload it is still there
    await expect(page.getByTestId('sync-state')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('task-mentions')).toContainText('Blog post');
  });

  test('pasting six lines into a task name makes six tasks', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('sidebar-new-project').click();
    await page.getByTestId('new-project-name').fill('Paste project');
    await page.getByTestId('new-project-create').click();
    await page.getByTestId('view-add-task').click();
    const name = page.getByTestId('list-row').first().getByRole('textbox');
    await name.focus();
    await name.evaluate((input) => {
      const data = new DataTransfer();
      data.setData('text/plain', ['Eggs', '- Milk', '', 'Bread', 'Butter', 'Cheese', 'Apples'].join('\n'));
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(page.getByTestId('list-row')).toHaveCount(6);
    const names = await page
      .getByTestId('list-row')
      .getByRole('textbox')
      .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    expect(names).toEqual(['Eggs', 'Milk', 'Bread', 'Butter', 'Cheese', 'Apples']);
  });

  test('completing a task offers to complete its open subtasks too', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('open-palette').click();
    await page.getByTestId('palette-input').fill('Move house');
    await page.getByTestId('palette-item-create:task').click();
    const pane = page.getByTestId('task-pane');
    for (const name of ['Pack boxes', 'Hand over keys']) {
      const add = pane.getByRole('textbox', { name: 'Add subtask' });
      await add.fill(name);
      await add.press('Enter');
    }
    await expect(pane.getByRole('heading', { name: 'Subtasks 0/2' })).toBeVisible();
    await page.getByTestId('pane-complete').click();
    const extra = page.getByTestId('toast-extra');
    await expect(extra).toHaveText('Also complete subtasks (2)');
    await extra.click();
    await expect(page.getByTestId('toast').filter({ hasText: '2 tasks completed.' })).toBeVisible();
    // the first toast stays and still brings the task back
    await expect(page.getByTestId('toast').filter({ hasText: '“Move house” completed.' })).toBeVisible();
    await expect(extra).toHaveCount(0);
    await expect(pane.getByRole('heading', { name: 'Subtasks 2/2' })).toBeVisible();
  });

  test('the command bar creates and finds tasks', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('open-palette').click();
    await page.getByTestId('palette-input').fill('Write the release notes');
    await page.getByTestId('palette-item-create:task').click();
    await expect(page.getByTestId('pane-name')).toHaveValue('Write the release notes');
    await page.getByTestId('pane-close').click();
    await page.getByTestId('open-palette').click();
    await page.getByTestId('palette-input').fill('release notes');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('pane-name')).toHaveValue('Write the release notes');
  });

  test('quick add understands @me and a date word', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('create-button').click();
    await page.getByTestId('create-core.task').click();
    await page.getByTestId('quick-add-input').fill('Call the printer tomorrow @me');
    await expect(page.getByTestId('quick-add')).toContainText(/Tomorrow|Morgen/);
    await page.getByTestId('quick-add-create').click();
    // in-app navigation: a reload right away could come before the autosave
    await page.getByTestId('nav-core.my-tasks').click();
    await expect(page.getByRole('row', { name: /Call the printer/ })).toBeVisible();
  });

  test('deleting the open task closes its pane without an error', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('sidebar-new-project').click();
    await page.getByTestId('new-project-name').fill('Deleting');
    await page.getByTestId('new-project-create').click();
    await page.getByTestId('view-add-task').click();
    const name = page.getByTestId('list-row').first().getByRole('textbox');
    await name.fill('Delete me');
    await name.blur();
    await page.getByTestId('list-row').first().hover();
    await page
      .getByTestId('list-row')
      .first()
      .getByRole('button', { name: /Details/ })
      .click();
    await page.getByTestId('task-more').click();
    // it asks first: no, then yes
    await page.getByTestId('task-delete').click();
    await page.getByTestId('delete-cancel').click();
    await expect(page.getByTestId('list-row')).toHaveCount(1);
    await page.getByTestId('task-more').click();
    await page.getByTestId('task-delete').click();
    await page.getByTestId('delete-confirm').click();
    await expect(page.getByTestId('list-row')).toHaveCount(0);
    await expect(page).not.toHaveURL(/task=/);
    await expect(page.getByText("That's not possible right now.")).toBeHidden();

    // the message counts down 30 seconds and brings it back
    const message = page.getByTestId('toast').filter({ hasText: 'Delete me' });
    await expect(message.getByTestId('toast-seconds')).toHaveText(/2\d|30/);
    await message.getByTestId('toast-action').click();
    await expect(page.getByTestId('list-row').first().getByRole('textbox')).toHaveValue('Delete me');

    // "Don't ask again": the next time it is deleted at once
    const remove = async () => {
      await page.getByTestId('list-row').first().hover();
      await page
        .getByTestId('list-row')
        .first()
        .getByRole('button', { name: /Details/ })
        .click();
      await page.getByTestId('task-more').click();
      await page.getByTestId('task-delete').click();
    };
    await remove();
    await page.getByTestId('delete-dont-ask').click();
    await page.getByTestId('delete-confirm').click();
    await page.getByTestId('toast-action').click();
    await expect(page.getByTestId('list-row')).toHaveCount(1);
    await remove();
    await expect(page.getByTestId('list-row')).toHaveCount(0);
    await expect(page.getByTestId('delete-dialog')).toBeHidden();
  });

  test('Ovi opens his menu', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('ovi-button').click();
    await expect(page.getByTestId('ovi-bubble')).toBeVisible();
    await page.getByTestId('ovi-brief').click();
    await expect(page.getByTestId('ovi-bubble')).toContainText(/Today|Heute/);
  });
});
