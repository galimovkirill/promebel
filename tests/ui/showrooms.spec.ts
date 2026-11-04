import { expect, fixtureShowroom, test } from './fixtures';

test('admin creates, edits and archives showrooms', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/showrooms');
  await expect(page.getByRole('heading', { name: 'Салоны' })).toBeVisible();
  await expect(page.getByText(fixtureShowroom.name)).toBeVisible();

  await page.getByRole('button', { name: 'Создать салон' }).click();
  const createForm = page.getByRole('dialog', { name: 'Создать салон' });
  await expect(createForm.getByLabel('Электронная почта')).toHaveCount(0);
  await expect(createForm.getByLabel('Название')).toHaveAttribute(
    'placeholder',
    'Например, Салон на Ленинском',
  );
  await expect(createForm.getByLabel('Адрес')).toHaveAttribute(
    'placeholder',
    'Город, улица, дом',
  );
  await createForm.getByLabel('Код').fill('spb-01');
  await createForm.getByLabel('Название').fill('Салон на Невском');
  await createForm
    .getByLabel('Адрес')
    .fill('Санкт-Петербург, Невский проспект, 1');
  await createForm.getByLabel('Телефон').fill('+7 812 000-00-00');
  await createForm.getByRole('button', { name: 'Создать салон' }).click();
  await expect(page.getByText('Салон создан.')).toBeVisible();
  expect(api.mutations[0].body).toEqual({
    code: 'SPB-01',
    name: 'Салон на Невском',
    address: 'Санкт-Петербург, Невский проспект, 1',
    phoneNumber: '+7 (812) 000-00-00',
  });
  await expect(page.getByText('Салон на Невском')).toBeVisible();

  await page
    .getByRole('button', {
      name: `Редактировать салон ${fixtureShowroom.name}`,
    })
    .click();
  const editForm = page.getByRole('dialog', { name: 'Редактировать салон' });
  await editForm.getByLabel('Название').fill('Салон на Ленинском проспекте');
  await editForm.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.getByText('Салон обновлён.')).toBeVisible();

  await page
    .getByRole('button', {
      name: `Архивировать салон Салон на Ленинском проспекте`,
    })
    .click();
  await expect(page.getByText('Салон архивирован.')).toBeVisible();
  await expect(page.getByText('В архиве')).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Вернуть в работу салон Салон на Ленинском проспекте',
    })
    .click();
  await expect(page.getByText('Салон возвращён в работу.')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('showrooms.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of ['designer'] as const) {
  test(`showroom management is admin-only for ${role}`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    api.allowMutations = true;
    await page.goto('/showrooms');
    await expect(page).toHaveURL((url) => url.pathname === '/showrooms');
    await expect(page.getByRole('heading', { name: 'Салоны' })).toBeVisible();
    await expect(page.getByText(fixtureShowroom.name)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Создать салон' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('columnheader', { name: 'Действия' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', {
        name: /Редактировать салон|Архивировать салон|Вернуть в работу салон/,
      }),
    ).toHaveCount(0);
    await page.goto('/orders');
    await page.getByRole('link', { name: 'Салоны', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/showrooms');
    await expect(page.getByText(fixtureShowroom.name)).toBeVisible();
    await page.screenshot({
      path: info.outputPath('showrooms-read-only.png'),
      fullPage: true,
      animations: 'disabled',
    });
    const responses = await page.evaluate(async () => {
      const list = await fetch('/api/v1/showrooms?page=1&pageSize=100');
      const create = await fetch('/api/v1/showrooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'TEST', name: 'Тестовый салон' }),
      });
      const edit = await fetch(
        '/api/v1/showrooms/10000000-0000-4000-8000-000000000001',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: 0, name: 'Недоступное изменение' }),
        },
      );
      return { list: list.status, create: create.status, edit: edit.status };
    });
    expect(responses).toEqual({ list: 200, create: 403, edit: 403 });
  });
}

test('order stores the selected showroom in its details', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
    })
    .click();
  await expect(
    page
      .getByRole('dialog', { name: 'Редактировать заказ' })
      .getByText(`${fixtureShowroom.name} (${fixtureShowroom.code})`, {
        exact: true,
      }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.getByText('Заказ обновлён.')).toBeVisible();
  expect(api.mutations.at(-1)?.body?.showroomId).toBe(fixtureShowroom.id);
  await page
    .getByRole('button', {
      name: `Показать подробности заказа ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  const details = page.getByLabel(
    `Подробная информация о заказе ${api.orders[0].number}`,
  );
  await expect(details).toContainText(
    `${fixtureShowroom.name} (${fixtureShowroom.code})`,
  );
  await page.screenshot({
    path: info.outputPath('order-showroom-details.png'),
    fullPage: true,
    animations: 'disabled',
  });
});
