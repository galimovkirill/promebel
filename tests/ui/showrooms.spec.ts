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

for (const role of [
  'designer',
  'technologist',
  'senior_technologist',
  'claims_manager',
] as const) {
  test(`showroom management is admin-only for ${role}`, async ({
    page,
    api,
  }) => {
    api.role = role;
    api.allowMutations = true;
    await page.goto('/showrooms');
    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByRole('link', { name: 'Салоны' })).toHaveCount(0);
    const responses = await page.evaluate(async () => {
      const list = await fetch('/api/v1/showrooms?page=1&pageSize=100');
      const create = await fetch('/api/v1/showrooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'TEST', name: 'Тестовый салон' }),
      });
      return { list: list.status, create: create.status };
    });
    expect(responses).toEqual({ list: 200, create: 403 });
  });
}

test('order stores the selected showroom', async ({ page, api }, info) => {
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
  const showroomCell = page.getByRole('cell', {
    name: fixtureShowroom.code,
  });
  await expect(showroomCell).toBeVisible();
  await showroomCell.hover();
  const showroomTooltip = page.getByRole('tooltip');
  await expect(
    showroomTooltip.getByText(fixtureShowroom.name, { exact: true }),
  ).toBeVisible();
  await expect(
    showroomTooltip.getByText(fixtureShowroom.address!, { exact: true }),
  ).toBeVisible();
  if (info.project.name === 'mobile') {
    await showroomCell.evaluate((element) =>
      element.scrollIntoView({ block: 'nearest', inline: 'center' }),
    );
  }
  await page.screenshot({
    path: info.outputPath('order-showroom-column.png'),
    fullPage: true,
    animations: 'disabled',
  });
});
