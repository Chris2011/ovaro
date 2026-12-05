import { expect, test } from '@playwright/test';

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
});
