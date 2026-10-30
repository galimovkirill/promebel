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
  await trigger.click();

  const menu = page.getByRole('navigation', { name: 'Разделы управления' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link')).toHaveText([
    'Пользователи',
    'Салоны',
    'Чёрный список',
    'Настройки фабрики',
  ]);
  await page.screenshot({
    path: info.outputPath('management-menu.png'),
    animations: 'disabled',
  });

  await menu.getByRole('link', { name: 'Чёрный список', exact: true }).click();
  await expect(page).toHaveURL(/\/blacklist$/);
  await expect(trigger).toHaveClass(/active/);
  await expect(menu).not.toBeVisible();
});

for (const role of ['senior_technologist', 'claims_manager'] as const) {
  test(`admin creates ${role} with Russian role labels`, async ({
    page,
    api,
  }, info) => {
    api.allowMutations = true;
    await page.goto('/users');
    await page
      .getByRole('button', { name: 'Создать пользователя', exact: true })
      .click();
    const form = page.getByRole('dialog', {
      name: 'Создать пользователя',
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
      .getByRole('button', { name: 'Создать пользователя', exact: true })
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
