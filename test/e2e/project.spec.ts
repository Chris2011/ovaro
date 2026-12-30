import { expect, test } from './fixtures';

/** A project's own setup through the real UI: the add menu, a new field from the List, Customize and Share. */
test.describe('Ovaro project setup', () => {
  test('adds a milestone and a field, customizes tabs and shares', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('sidebar-new-project').click();
    await page.getByTestId('new-project-name').fill('Setup project');
    await page.getByTestId('new-project-create').click();
    await expect(page.getByTestId('project-name')).toHaveValue('Setup project');

    // the add menu: a milestone
    await page.getByTestId('view-add-more').click();
    await page.getByTestId('view-add-milestone').click();
    const name = page.getByTestId('list-row').first().getByRole('textbox');
    await expect(name).toBeFocused();
    await name.fill('Launch');
    await name.blur();

    // "+" in the List's header: a new single-select field becomes a column
    await page.getByTestId('list-add-field').click();
    await page.getByTestId('new-field-name').fill('Phase');
    await page.getByTestId('new-field-type').selectOption('enum');
    await page.getByTestId('new-field-options').fill('Plan, Build');
    await page.getByTestId('new-field-create').click();
    await expect(page.getByRole('columnheader', { name: 'Phase' })).toBeVisible();

    // Customize lists the field; Share switches who can see the project
    await page.getByTestId('project-customize-open').click();
    await expect(page.getByTestId('project-customize').getByText('Phase')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('project-share-open').click();
    await page.getByTestId('project-share').getByRole('radio', { name: 'Only members' }).click();
    await expect(page.getByTestId('project-share').getByRole('radio', { name: 'Only members' })).toHaveAttribute('aria-checked', 'true');
  });

  test('sidebar: a right click opens the project menu; the edge drags the sidebar wider and keeps it', async ({ page }) => {
    await page.goto('/home');
    await page.getByTestId('sidebar-new-project').click();
    await page.getByTestId('new-project-name').fill('Menu project');
    await page.getByTestId('new-project-create').click();
    await expect(page.getByTestId('project-name')).toHaveValue('Menu project');

    const row = page.locator('[data-testid^="sidebar-project-"]', { hasText: 'Menu project' });
    await row.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: 'Project actions' });
    await expect(menu.getByRole('menuitem', { name: 'Duplicate project' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await row.click({ button: 'right' });
    await menu.getByRole('menuitem', { name: 'Archive project' }).click();
    await expect(menu).toBeHidden();
    await expect(row).toBeHidden();
    // the message brings it back; deleting asks first, and "Restore" brings it back too
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(row).toBeVisible();
    await row.click({ button: 'right' });
    await menu.getByRole('menuitem', { name: 'Delete project' }).click();
    const dialog = page.getByTestId('project-delete-dialog');
    await expect(dialog).toContainText('Delete “Menu project”?');
    await expect(page.getByTestId('project-delete-original')).toHaveCount(0);
    await page.getByTestId('project-delete-confirm').click();
    await expect(row).toBeHidden();
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(row).toBeVisible();

    const edge = page.getByTestId('sidebar-resize');
    const box = (await edge.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 100, box.y + 200, { steps: 5 });
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && /\/settings\/.*sidebarWidth/.test(r.url()));
    await page.mouse.up();
    await expect(edge).toHaveAttribute('aria-valuenow', '340');
    await saved;
    await page.reload();
    await expect(page.getByTestId('sidebar-resize')).toHaveAttribute('aria-valuenow', '340');
  });

  test('split view: a task and a section dragged into the other project move there; undo brings them back', async ({ page }) => {
    const create = async (name: string) => {
      await page.getByTestId('sidebar-new-project').click();
      await page.getByTestId('new-project-name').fill(name);
      await page.getByTestId('new-project-create').click();
      await expect(page.getByTestId('project-name')).toHaveValue(name);
    };
    await page.goto('/home');
    await create('Split target');
    await create('Split source');
    await page.getByTestId('view-add-task').click();
    const name = page.getByTestId('list-row').first().getByRole('textbox');
    await name.fill('Move me');
    await name.blur();
    await page.getByTestId('add-section').click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Moving');
    await page.keyboard.press('Enter');

    await page.getByTestId('project-split').click();
    await page.getByTestId('split-pick').click();
    await page.getByRole('button', { name: 'Split target' }).click();
    const split = page.getByTestId('split-pane');
    await expect(split.getByTestId('split-pick')).toContainText('Split target');

    // the task: from the source's List into the target's section
    await page.getByTestId('list-row').first().dragTo(split.locator('section[data-section]').first());
    await expect(split.getByTestId('list-row')).toHaveCount(1);
    await expect(split.getByTestId('list-row').getByRole('textbox')).toHaveValue('Move me');

    // the section "Moving": its handle into the target's List
    const sections = page.locator('section[data-section]');
    await expect(sections).toHaveCount(3);
    await page.getByTestId('section-drag').nth(1).dragTo(split.locator('section[data-section]').first());
    await expect(split.locator('section[data-section]')).toHaveCount(2);
    await expect(split.getByRole('textbox', { name: 'Section name' }).first()).toHaveValue('Moving');

    await page.getByTestId('undo').click();
    await expect(split.locator('section[data-section]')).toHaveCount(1);
    await page.getByTestId('undo').click();
    await expect(split.getByTestId('list-row')).toHaveCount(0);

    await page.getByTestId('split-close').click();
    await expect(split).toBeHidden();
  });
});
