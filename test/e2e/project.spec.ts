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
