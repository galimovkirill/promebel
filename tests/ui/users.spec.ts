import { test, expect } from './fixtures';

test('employee filters combine across pages, persist and reset', async ({
  page,
  api,
}, info) => {
  api.users = Array.from({ length: 31 }, (_, index) => ({
    id: String(index + 1),
    name: index >= 25 ? 'Петров Иван Александрович' : `Волкова Анна ${index}`,
    firstName: index >= 25 ? 'Иван' : 'Анна',
    lastName: index >= 25 ? 'Петров' : 'Волкова',
    middleName: index >= 25 ? 'Александрович' : null,
    email: `employee${index}@example.test`,
    role: index % 2 === 0 ? 'admin' : 'designer',
    createdAt: '2026-11-01T00:00:00Z',
  }));
  await page.goto('/users');
  const filters = page.getByRole('region', { name: 'Фильтры', exact: true });
  const table = page.getByRole('table');
  await expect(
    table.getByText('employee0@example.test', { exact: true }),
  ).toBeVisible();
  await page.getByTitle('2', { exact: true }).click();
  await expect(
    table.getByText('employee25@example.test', { exact: true }),
  ).toBeVisible();
  await filters.getByLabel('ФИО', { exact: true }).fill('  ИВАН   петр  ');
  await filters.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(
    table.getByText('employee25@example.test', { exact: true }),
  ).toBeVisible();
  await expect(
    table.getByText('employee0@example.test', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText('Учётных записей: 6')).toBeVisible();
  await page.reload();
  await expect(filters.getByLabel('ФИО', { exact: true })).toHaveValue(
    'ИВАН   петр',
  );
  await filters
    .getByLabel('Электронная почта', { exact: true })
    .fill('EMPLOYEE27@');
  await filters
    .getByRole('combobox', { name: 'Роль', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Дизайнер', { exact: true })
    .click();
  await filters.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.getByText('Учётных записей: 1')).toBeVisible();
  await expect(
    table.getByText('employee27@example.test', { exact: true }),
  ).toBeVisible();
  await expect(filters).toContainText('Выбрано: 3');
  await page.screenshot({
    path: info.outputPath('users-filters.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await filters
    .getByRole('combobox', { name: 'Роль', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Администратор', { exact: true })
    .click();
  await filters.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.getByText('Учётных записей: 0')).toBeVisible();
  await expect(table.locator('.ant-empty-description')).toHaveText(
    'Нет данных',
  );
  await filters.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page.getByText('Учётных записей: 31')).toBeVisible();
  await expect(
    table.getByText('employee0@example.test', { exact: true }),
  ).toBeVisible();
  await expect(filters.getByLabel('ФИО', { exact: true })).toHaveValue('');
  await expect(
    filters.getByLabel('Электронная почта', { exact: true }),
  ).toHaveValue('');
  await expect(
    filters.getByRole('button', { name: 'Сбросить', exact: true }),
  ).toBeDisabled();
});

test('employee filters retain inputs after a failed request and recover', async ({
  page,
  api,
}, info) => {
  await page.goto('/users');
  const filters = page.getByRole('region', { name: 'Фильтры', exact: true });
  await expect(
    filters.getByRole('button', { name: 'Применить', exact: true }),
  ).toBeEnabled();
  api.fail('GET', '/api/v1/users', {
    status: 500,
    message: 'Internal server error',
  });
  await filters.getByLabel('ФИО', { exact: true }).fill('Петров');
  await filters.getByRole('button', { name: 'Применить', exact: true }).click();
  const alert = page
    .getByRole('alert')
    .filter({ hasText: 'Не удалось загрузить сотрудников.' });
  await expect(alert).toBeVisible({ timeout: 15000 });
  await expect(
    page.getByText('Error (status code: 500)', { exact: true }),
  ).toHaveCount(0);
  await expect(filters.getByLabel('ФИО', { exact: true })).toHaveValue(
    'Петров',
  );
  await page.screenshot({
    path: info.outputPath('users-filters-error.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/users');
  await alert.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(alert).not.toBeVisible();
  await expect(filters.getByLabel('ФИО', { exact: true })).toHaveValue(
    'Петров',
  );
});
