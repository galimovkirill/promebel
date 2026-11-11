import { test, expect } from './fixtures';
import { ROLE_LABELS } from '../../apps/frontend/src/api/types';

test('admin sections are grouped in the management menu', async ({
  page,
  api,
}, info) => {
  api.role = 'admin';
  await page.goto('/orders');

  const trigger = page.getByRole('button', {
    name: 'Открыть разделы управления',
  });
  await expect(trigger).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Аналитика', exact: true }),
  ).not.toBeVisible();
  await trigger.click();

  const menu = page.getByRole('navigation', { name: 'Разделы управления' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link')).toHaveText([
    'Аналитика',
    'Сотрудники',
    'Настройки фабрики',
    'Шаблоны договоров',
    'Матрасы',
  ]);
  await page.screenshot({
    path: info.outputPath('management-menu.png'),
    animations: 'disabled',
  });

  await menu.getByRole('link', { name: 'Аналитика', exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await expect(trigger).toHaveClass(/active/);
  await expect(menu).not.toBeVisible();
  await trigger.click();
  await menu.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  await expect(page).toHaveURL(/\/users$/);
  await expect(trigger).toHaveClass(/active/);
  await expect(menu).not.toBeVisible();
  await trigger.click();
  await menu.getByRole('link', { name: 'Матрасы', exact: true }).click();
  await expect(page).toHaveURL(/\/mattresses$/);
  await expect(trigger).toHaveClass(/active/);
  await expect(menu).not.toBeVisible();
});

for (const role of ['admin', 'designer'] as const) {
  test(`admin creates ${role} with Russian role labels`, async ({
    page,
    api,
  }, info) => {
    api.allowMutations = true;
    await page.goto('/users');
    await page
      .getByRole('button', { name: 'Создать сотрудника', exact: true })
      .click();
    const form = page.getByRole('dialog', {
      name: 'Создать сотрудника',
      exact: true,
    });
    await expect(form.getByLabel('Фамилия', { exact: true })).toHaveAttribute(
      'placeholder',
      'Например, Иванов',
    );
    await expect(form.getByLabel('Пароль', { exact: true })).toHaveAttribute(
      'placeholder',
      'Введите пароль',
    );
    await form.getByLabel('Фамилия', { exact: true }).fill('Сотрудник');
    await form.getByLabel('Имя', { exact: true }).fill('Новый');
    await form.getByLabel('Отчество', { exact: true }).fill('Тестович');
    await form
      .getByLabel('Электронная почта', { exact: true })
      .fill(`${role}@example.test`);
    await form.getByLabel('Пароль', { exact: true }).fill('Test-password-42');
    await form
      .getByRole('combobox', { name: 'Роль', exact: true })
      .press('ArrowDown');
    await expect(
      page.locator(
        '.ant-select-dropdown:visible .ant-select-item-option-content',
      ),
    ).toHaveText(['Администратор', 'Дизайнер']);
    await page
      .locator('.ant-select-dropdown')
      .getByText(ROLE_LABELS[role], { exact: true })
      .click();
    await expect(form).toContainText(ROLE_LABELS[role]);
    await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await expect(
      form.getByRole('button', { name: 'Закрыть', exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath('create-user-role.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await form
      .getByRole('button', { name: 'Создать сотрудника', exact: true })
      .click();
    await expect(form).not.toBeVisible();
    const row = page.getByRole('row').filter({
      has: page.getByRole('cell', {
        name: `${role}@example.test`,
        exact: true,
      }),
    });
    await expect(row).toContainText(ROLE_LABELS[role]);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    expect(api.mutations[0].body?.role).toBe(role);
    expect(api.mutations[0].body).toMatchObject({
      firstName: 'Новый',
      lastName: 'Сотрудник',
      middleName: 'Тестович',
    });
    await page.screenshot({
      path: info.outputPath('users-role.png'),
      fullPage: true,
      animations: 'disabled',
    });
  });
}

test('admin edits and deletes users with safe self-account controls', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.users = [
    {
      id: '1',
      name: 'Тестовый сотрудник',
      firstName: 'Сотрудник',
      lastName: 'Тестовый',
      middleName: null,
      email: 'employee@example.test',
      role: 'admin',
      createdAt: '2026-10-09T00:00:00.000Z',
    },
    {
      id: '2',
      name: 'Иванов Иван Иванович',
      firstName: 'Иван',
      lastName: 'Иванов',
      middleName: 'Иванович',
      email: 'ivanov@example.test',
      role: 'designer',
      createdAt: '2026-10-20T00:00:00.000Z',
    },
  ];
  await page.goto('/users');

  await expect(
    page.getByRole('button', {
      name: 'Удалить сотрудника Тестовый сотрудник',
    }),
  ).toHaveCount(0);
  await page
    .getByRole('button', {
      name: 'Редактировать сотрудника Тестовый сотрудник',
    })
    .click();
  const selfForm = page.getByRole('dialog', {
    name: 'Редактировать сотрудника',
  });
  await expect(selfForm.getByRole('combobox', { name: 'Роль' })).toBeDisabled();
  await selfForm.getByRole('button', { name: 'Закрыть' }).click();

  await page
    .getByRole('button', {
      name: 'Редактировать сотрудника Иванов Иван Иванович',
    })
    .click();
  const editForm = page.getByRole('dialog', {
    name: 'Редактировать сотрудника',
  });
  await editForm.getByLabel('Фамилия', { exact: true }).fill('Петров');
  await editForm.getByRole('combobox', { name: 'Роль' }).press('ArrowDown');
  await page
    .locator('.ant-select-dropdown')
    .getByText('Администратор', { exact: true })
    .click();
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('users-edit.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await editForm.getByRole('button', { name: 'Сохранить' }).click();
  await expect(editForm).not.toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'Петров Иван Иванович', exact: true }),
  ).toBeVisible();
  expect(api.mutations[0]).toMatchObject({
    method: 'PATCH',
    path: '/api/v1/users/2',
    body: { lastName: 'Петров', role: 'admin' },
  });
  expect(api.mutations[0].body).not.toHaveProperty('password');

  await page
    .getByRole('button', {
      name: 'Удалить сотрудника Петров Иван Иванович',
    })
    .click();
  const deleteDialog = page.getByRole('dialog', {
    name: 'Удалить сотрудника?',
  });
  await deleteDialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(deleteDialog).not.toBeVisible();

  api.fail('DELETE', '/api/v1/users/2', {
    status: 409,
    message: 'Нельзя удалить пользователя, связанного с историей работы.',
  });
  await page
    .getByRole('button', {
      name: 'Удалить сотрудника Петров Иван Иванович',
    })
    .click();
  await deleteDialog
    .getByRole('button', { name: 'Удалить сотрудника', exact: true })
    .click();
  await expect(deleteDialog.getByRole('alert')).toContainText(
    'Нельзя удалить пользователя, связанного с заказами, платежами или документами.',
  );
  await page.screenshot({
    path: info.outputPath('users-delete-conflict.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('DELETE', '/api/v1/users/2');
  await deleteDialog
    .getByRole('button', { name: 'Удалить сотрудника', exact: true })
    .click();
  await expect(deleteDialog).not.toBeVisible();
  await expect(page.getByText('ivanov@example.test')).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('users-edit-delete.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of ['designer'] as const) {
  test(`user management is admin-only for ${role}`, async ({ page, api }) => {
    api.role = role;
    api.allowMutations = true;
    api.users = [
      {
        id: '2',
        name: 'Иванов Иван',
        firstName: 'Иван',
        lastName: 'Иванов',
        middleName: null,
        email: 'ivanov@example.test',
        role: 'designer',
        createdAt: '2026-10-20T00:00:00.000Z',
      },
    ];
    await page.goto('/users');
    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByRole('link', { name: 'Сотрудники' })).toHaveCount(0);
    const statuses = await page.evaluate(async () => {
      const responses = await Promise.all([
        fetch('/api/v1/users'),
        fetch('/api/v1/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
        fetch('/api/v1/users/2', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ firstName: 'Запрещено' }),
        }),
        fetch('/api/v1/users/2', { method: 'DELETE' }),
      ]);
      return responses.map(({ status }) => status);
    });
    expect(statuses).toEqual([403, 403, 403, 403]);
  });
}
