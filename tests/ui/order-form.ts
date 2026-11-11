import type { Locator, Page } from '@playwright/test';
import { expect, fixtureShowroom } from './fixtures';

export async function selectOrderAssignments(page: Page, dialog: Locator) {
  await dialog.getByRole('tab', { name: 'Клиент', exact: true }).click();
  await dialog
    .getByRole('combobox', { name: 'Салон', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText(`${fixtureShowroom.name} (${fixtureShowroom.code})`, {
      exact: true,
    })
    .click();
  await expect(
    dialog.getByRole('combobox', { name: 'Салон', exact: true }),
  ).toHaveAttribute('aria-expanded', 'false');
  // Selection restores focus while the popup closes. Finish that transition
  // before sending a key to another combobox.
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
  await dialog
    .getByRole('combobox', { name: 'Покупатель', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Иванова Анна Сергеевна · +7 (999) 123-45-67', { exact: true })
    .click();
  await fillOrderDeliveryRange(dialog);
  await dialog.getByRole('tab', { name: 'Клиент', exact: true }).click();
}

export async function fillOrderDeliveryRange(dialog: Locator) {
  await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  const productType = dialog.getByRole('combobox', {
    name: 'Тип изделия',
    exact: true,
  });
  if (
    !(await productType.inputValue()) &&
    !(await dialog
      .locator('.ant-select-selection-item')
      .filter({ hasText: /^(Корпусная мебель|Кровать)$/ })
      .count())
  ) {
    await productType.press('ArrowDown');
    await dialog
      .page()
      .locator('.ant-select-dropdown:visible')
      .getByText('Корпусная мебель', { exact: true })
      .click();
  }
  const from = dialog.getByPlaceholder('От', { exact: true });
  if (!(await from.inputValue())) {
    await from.fill('08.11.2026');
    await dialog.getByPlaceholder('До', { exact: true }).fill('15.11.2026');
    await dialog.getByPlaceholder('До', { exact: true }).press('Enter');
  }
}
