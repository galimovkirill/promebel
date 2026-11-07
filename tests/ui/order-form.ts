import type { Locator, Page } from '@playwright/test';
import { fixtureShowroom } from './fixtures';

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
  await dialog
    .getByRole('combobox', { name: 'Покупатель', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Иванова Анна Сергеевна · +7 (999) 123-45-67', { exact: true })
    .click();
}
