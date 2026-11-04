import { test, expect } from './fixtures';
import type { Role } from '../../apps/frontend/src/api/types';

for (const role of ['admin', 'designer'] satisfies Role[]) {
  test(`blacklist is readable by ${role} with admin-only mutations`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    api.allowMutations = true;
    await page.goto('/orders');
    const mainNavigation = page.getByRole('navigation', {
      name: 'Основная навигация',
    });
    await expect(
      mainNavigation.getByRole('link', { name: 'Чёрный список' }),
    ).toBeVisible();
    await mainNavigation.getByRole('link', { name: 'Чёрный список' }).click();
    await expect(page).toHaveURL(/\/blacklist$/);
    await expect(
      page.getByRole('heading', { name: 'Чёрный список', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Сидоров Николай Павлович')).toBeVisible();
    await page.getByLabel('ФИО', { exact: true }).fill('Нет совпадений');
    await page.getByRole('button', { name: 'Применить' }).click();
    await expect(page.getByText('Сидоров Николай Павлович')).toHaveCount(0);
    await page.getByRole('button', { name: 'Сбросить' }).click();
    await expect(page.getByText('Сидоров Николай Павлович')).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`blacklist-${role}.png`),
      fullPage: true,
      animations: 'disabled',
    });

    if (role === 'admin') {
      await expect(
        page.getByRole('button', { name: 'Подать заявку', exact: true }),
      ).toHaveCount(0);
      await expect(page).toHaveURL(/\/blacklist$/);
      await expect(
        page.getByRole('heading', { name: 'Чёрный список', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Добавить в ЧС', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', {
          name: 'Редактировать запись Сидоров Николай Павлович',
        }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', {
          name: 'Удалить запись Сидоров Николай Павлович',
        }),
      ).toBeVisible();
      return;
    }

    await expect(
      page.getByRole('button', { name: 'Подать заявку', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Добавить в ЧС', exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /^Редактировать запись/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /^Удалить запись/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Открыть разделы управления' }),
    ).toHaveCount(0);
    const statuses = await page.evaluate(async () => {
      const entryId = '30000000-0000-4000-8000-000000000001';
      const create = {
        lastName: 'Запрещено',
        firstName: 'Сотруднику',
        phoneNumber: '+79990000000',
        reason: 'Проверка прав',
      };
      const update = { ...create, middleName: null };
      const responses = await Promise.all([
        fetch('/api/v1/blacklist'),
        fetch('/api/v1/blacklist/order-options'),
        fetch('/api/v1/blacklist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(create),
        }),
        fetch(`/api/v1/blacklist/${entryId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(update),
        }),
        fetch(`/api/v1/blacklist/${entryId}`, { method: 'DELETE' }),
      ]);
      return responses.map(({ status }) => status);
    });
    expect(statuses).toEqual([200, 200, 403, 403, 403]);
  });
}

test('administrators view, filter and manually add people to the blacklist', async ({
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
  await modal.getByRole('combobox', { name: 'Покупатель' }).click();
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

test('administrator edits and deletes blacklist entries', async ({
  page,
  api,
}, info) => {
  api.role = 'admin';
  api.allowMutations = true;
  await page.goto('/blacklist');

  await page
    .getByRole('button', {
      name: 'Редактировать запись Сидоров Николай Павлович',
    })
    .click();
  const editModal = page.getByRole('dialog', {
    name: 'Редактировать запись чёрного списка',
  });
  await expect(editModal.getByLabel('Фамилия')).toHaveValue('Сидоров');
  await expect(editModal.getByLabel('Имя', { exact: true })).toHaveValue(
    'Николай',
  );
  await editModal.screenshot({
    path: info.outputPath('blacklist-edit.png'),
    animations: 'disabled',
  });
  await editModal.getByLabel('Фамилия').fill('Сидорова');
  await editModal.getByLabel('Имя', { exact: true }).fill('Нина');
  await editModal.getByLabel('Отчество').fill('Павловна');
  await editModal.getByLabel('Телефон').fill('+7 999 111-22-33');
  await editModal.getByLabel('Причина').fill('Повторное нарушение условий');
  await editModal.getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByText('Сидорова Нина Павловна')).toBeVisible();
  await expect(
    page.getByText('Запись чёрного списка обновлена.'),
  ).toBeVisible();
  expect(api.mutations.at(-1)).toMatchObject({
    method: 'PATCH',
    path: '/api/v1/blacklist/30000000-0000-4000-8000-000000000001',
    body: {
      lastName: 'Сидорова',
      firstName: 'Нина',
      middleName: 'Павловна',
      phoneNumber: '+7 (999) 111-22-33',
      reason: 'Повторное нарушение условий',
    },
  });

  await page
    .getByRole('button', { name: 'Удалить запись Сидорова Нина Павловна' })
    .click();
  let deleteModal = page.getByRole('dialog', {
    name: 'Удалить запись из чёрного списка?',
  });
  await deleteModal.getByRole('button', { name: 'Отмена' }).click();
  await expect(deleteModal).toBeHidden();

  const deletePath = '/api/v1/blacklist/30000000-0000-4000-8000-000000000001';
  api.fail('DELETE', deletePath, {
    status: 500,
    message: 'Unexpected failure.',
  });
  await page
    .getByRole('button', { name: 'Удалить запись Сидорова Нина Павловна' })
    .click();
  deleteModal = page.getByRole('dialog', {
    name: 'Удалить запись из чёрного списка?',
  });
  await deleteModal.getByRole('button', { name: 'Удалить запись' }).click();
  await expect(
    deleteModal.getByText(
      'Не удалось выполнить запрос. Попробуйте ещё раз позже.',
    ),
  ).toBeVisible();
  await deleteModal.screenshot({
    path: info.outputPath('blacklist-delete-error.png'),
    animations: 'disabled',
  });

  api.recover('DELETE', deletePath);
  await deleteModal.getByRole('button', { name: 'Удалить запись' }).click();
  await expect(deleteModal).toBeHidden();
  await expect(page.getByText('В чёрном списке пока никого нет')).toBeVisible();
  await expect(
    page.getByText('Запись удалена из чёрного списка.'),
  ).toBeVisible();
  expect(api.mutations.at(-1)).toMatchObject({
    method: 'DELETE',
    path: deletePath,
  });
});
