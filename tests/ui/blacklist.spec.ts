import { test, expect } from './fixtures';
import type { Role } from '../../apps/frontend/src/api/types';

for (const role of [
  'admin',
  'designer',
  'technologist',
  'senior_technologist',
  'claims_manager',
] satisfies Role[]) {
  test(`blacklist is available to ${role}`, async ({ page, api }) => {
    api.role = role;
    await page.goto('/blacklist');
    await expect(
      page.getByRole('heading', { name: 'Чёрный список', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Добавить в ЧС', exact: true }),
    ).toBeVisible();
  });
}

test('employees view, filter and manually add people to the blacklist', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  await page.goto('/blacklist');

  await expect(
    page.getByRole('heading', { name: 'Чёрный список', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Сидоров Николай Павлович')).toBeVisible();
  await expect(page.getByText('Попытка мошенничества')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Адрес' })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('columnheader', { name: 'Номер заказа' }),
  ).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Добавил' })).toHaveCount(
    0,
  );
  await expect(page.getByText('Москва, ул. Примерная, д. 10')).toHaveCount(0);

  await page
    .getByRole('button', {
      name: 'Показать подробности о человеке Сидоров Николай Павлович',
    })
    .click();
  const details = page.getByLabel(
    'Подробная информация о человеке Сидоров Николай Павлович',
  );
  await expect(details.getByText('Москва, ул. Примерная, д. 10')).toBeVisible();
  await expect(details.getByText('НШ2801')).toBeVisible();
  await expect(details.getByText('Тестовый сотрудник')).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Скрыть подробности о человеке Сидоров Николай Павлович',
    })
    .click();
  await expect(details).toBeHidden();

  await page.getByRole('combobox', { name: 'Номер заказа' }).click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option-content')
    .filter({ hasText: /^НШ2801$/ })
    .click();
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText('Сидоров Николай Павлович')).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить' }).click();

  await expect(page.getByLabel('ФИО')).toHaveAttribute(
    'placeholder',
    'Фамилия, имя или отчество',
  );

  await page.getByLabel('Телефон').fill('79995554433');
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText('Сидоров Николай Павлович')).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить' }).click();

  await page.getByLabel('ФИО').fill('Несуществующий человек');
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText('В чёрном списке пока никого нет')).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить' }).click();

  await page.getByRole('button', { name: 'Добавить в ЧС' }).click();
  const modal = page.getByRole('dialog', { name: 'Добавить в чёрный список' });
  await modal.getByRole('tab', { name: 'Новый человек' }).click();
  await expect(modal.getByLabel('Фамилия')).toHaveAttribute(
    'placeholder',
    'Например, Иванов',
  );
  await expect(modal.getByLabel('Причина')).toHaveAttribute(
    'placeholder',
    'Опишите причину добавления в чёрный список',
  );
  await modal.getByLabel('Фамилия').fill('Петров');
  await modal.getByLabel('Имя', { exact: true }).fill('Пётр');
  await modal.getByLabel('Отчество').fill('Петрович');
  await modal.getByLabel('Причина').fill('Проверка обязательного телефона');
  await modal.getByRole('button', { name: 'Добавить в ЧС' }).click();
  await expect(modal.getByText('Введите телефон.')).toBeVisible();
  await modal.getByLabel('Телефон').fill('+7 900 111-22-33');
  await expect(modal.getByLabel('Адрес')).toHaveCount(0);
  await expect(modal.getByLabel('Номер заказа')).toHaveCount(0);
  await modal
    .getByLabel('Причина')
    .fill('Систематическое нарушение договорённостей');
  await modal.getByRole('button', { name: 'Добавить в ЧС' }).click();

  await expect(page.getByText('Петров Пётр Петрович')).toBeVisible();
  await expect(
    page.getByText('Человек добавлен в чёрный список.'),
  ).toBeVisible();
  expect(api.mutations.at(-1)).toMatchObject({
    method: 'POST',
    path: '/api/v1/blacklist',
    body: {
      lastName: 'Петров',
      firstName: 'Пётр',
      middleName: 'Петрович',
      phoneNumber: '+7 (900) 111-22-33',
      reason: 'Систематическое нарушение договорённостей',
    },
  });
});

test('existing-customer mode searches that customer orders', async ({
  page,
  api,
}) => {
  await page.goto('/blacklist');
  await page.getByRole('button', { name: 'Добавить в ЧС' }).click();
  const modal = page.getByRole('dialog', { name: 'Добавить в чёрный список' });
  await modal.getByRole('combobox', { name: 'Клиент' }).click();
  await page.getByText('Иванова Анна Сергеевна').click();
  const orderSelect = modal.getByRole('combobox', { name: 'Номер заказа' });
  await orderSelect.click();
  await orderSelect.fill('НШ28');
  await expect(
    page
      .locator('.ant-select-dropdown:visible')
      .getByText('НШ2801', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => api.orderQueries.some((query) => query.includes('number=')))
    .toBe(true);
});
