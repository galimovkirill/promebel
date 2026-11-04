import { test, expect, fixtureCustomer } from './fixtures';
import { ROLE_LABELS } from '../../apps/frontend/src/api/types';

for (const role of Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[]) {
  test(`clients are available to ${role}`, async ({ page, api }) => {
    api.role = role;
    await page.goto('/');
    await expect(page).toHaveURL(/\/orders(?:\?|$)/);
    await expect(
      page.getByRole('heading', { name: 'Заказы', exact: true }),
    ).toBeVisible();
    await page.goto('/clients');
    await expect(page).toHaveURL(/\/clients$/);
    await expect(
      page.getByRole('heading', { name: 'Клиенты', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Добавить клиента', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('cell', { name: 'Иванова Анна Сергеевна', exact: true }),
    ).toBeVisible();
    const edit = page.getByRole('button', {
      name: 'Редактировать клиента Иванова Анна Сергеевна',
      exact: true,
    });
    await expect(edit).toBeVisible();
    await expect(edit).toHaveText('');
    await expect(
      page.getByRole('button', {
        name: 'Удалить клиента Иванова Анна Сергеевна',
        exact: true,
      }),
    ).toHaveCount(role === 'admin' ? 1 : 0);
    await edit.click();
    const form = page.getByRole('dialog', {
      name: 'Редактировать клиента',
      exact: true,
    });
    await expect(form.getByLabel('Имя', { exact: true })).toHaveValue('Анна');
    await form.getByRole('button', { name: 'Отмена', exact: true }).click();
  });
}

test('clients table shows contact details and paginates beyond 50 records', async ({
  page,
  api,
}, info) => {
  api.customers = Array.from({ length: 61 }, (_, index) => ({
    ...fixtureCustomer,
    id: `client-${index}`,
    lastName: `Клиент${String(index).padStart(2, '0')}`,
  }));
  await page.goto('/clients');
  await expect(page.getByText('Клиентов: 61', { exact: true })).toBeVisible();
  for (const label of [
    'Клиент',
    'Тип',
    'Телефон / ИНН',
    'Паспорт / КПП',
    'Кем выдан / ОГРН',
  ]) {
    await expect(
      page.getByRole('columnheader', { name: label, exact: true }),
    ).toBeAttached();
  }
  for (const label of ['Адрес', 'Этаж', 'Лифт']) {
    await expect(
      page.getByRole('columnheader', { name: label, exact: true }),
    ).toHaveCount(0);
  }
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('clients-table.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByLabel('Следующая страница', { exact: true }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Клиент25' }),
  ).toHaveCount(1);
  await page.getByLabel('Следующая страница', { exact: true }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Клиент60' }),
  ).toHaveCount(1);
  await expect(
    page.getByRole('row').filter({ hasText: 'Клиент00' }),
  ).toHaveCount(0);
  // Ant Design hides the page-size selector at phone widths.
  if (info.project.name === 'desktop') {
    await page
      .getByRole('combobox', { name: 'Записей на странице', exact: true })
      .press('ArrowDown');
    await page
      .locator('.ant-select-dropdown:visible')
      .getByText('10 / стр.', { exact: true })
      .click();
    await expect(
      page.getByRole('row').filter({ hasText: 'Клиент00' }),
    ).toHaveCount(1);
    await expect(
      page.getByRole('row').filter({ hasText: 'Клиент10' }),
    ).toHaveCount(0);
  }
});

test('linked client type restriction is readable', async ({
  page,
}, testInfo) => {
  await page.goto('/clients');
  await page
    .getByRole('button', {
      name: 'Редактировать клиента Иванова Анна Сергеевна',
      exact: true,
    })
    .click();
  const form = page.getByRole('dialog', {
    name: 'Редактировать клиента',
    exact: true,
  });
  const restriction = form.getByRole('note');
  await expect(restriction).toContainText(
    'Тип клиента нельзя изменить после создания связанного заказа.',
  );
  await expect(form.getByLabel('Тип клиента', { exact: true })).toBeDisabled();
  await form.screenshot({
    path: testInfo.outputPath('linked-client-type-restriction.png'),
    animations: 'disabled',
  });
});

test('legal entity creation uses requisites instead of personal fields', async ({
  page,
  api,
}, testInfo) => {
  api.allowMutations = true;
  await page.goto('/clients');
  await page.getByRole('button', { name: 'Добавить клиента' }).click();
  const form = page.getByRole('dialog', { name: 'Добавить клиента' });
  await form.locator('.ant-select-selector').click();
  await page
    .locator('.ant-select-item-option')
    .filter({ hasText: 'Юридическое лицо' })
    .click();
  await expect(form.getByLabel('Имя', { exact: true })).toHaveCount(0);
  await form.getByLabel('Наименование юридического лица').fill('ООО «Тест»');
  await form.getByLabel('ИНН', { exact: true }).fill('7801234567');
  await form.getByLabel('КПП', { exact: true }).fill('780101001');
  await form.getByLabel('ОГРН', { exact: true }).fill('1234567890123');
  await form.getByLabel('БИК', { exact: true }).fill('044030653');
  await form
    .getByLabel('Расчётный счёт', { exact: true })
    .fill('40702810100000000001');
  await form.getByLabel('Наименование банка').fill('Тестовый банк');
  await form.getByLabel('Генеральный директор').fill('Иванов Иван Иванович');
  await form.screenshot({
    path: testInfo.outputPath('legal-customer-form.png'),
    animations: 'disabled',
  });
  await form.locator('.ant-select-selector').click();
  await page.locator('.ant-select-dropdown:visible').screenshot({
    path: testInfo.outputPath('customer-type-selected-option.png'),
    animations: 'disabled',
  });
  await form.getByLabel('Тип клиента', { exact: true }).press('Escape');
  await form
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'ООО «Тест»' }),
  ).toContainText('Юридическое лицо');
  expect(api.customers.at(-1)).toMatchObject({
    type: 'legalEntity',
    legalName: 'ООО «Тест»',
    inn: '7801234567',
    firstName: null,
  });
});

test('client editing preserves values on error, clears optional details and updates linked orders', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.customers[0] = {
    ...fixtureCustomer,
    email: 'anna@example.ru',
    passportNumber: '4510 123456',
    passportIssuedBy: 'Тестовый отдел',
  };
  await page.goto('/clients');
  const edit = page.getByRole('button', {
    name: 'Редактировать клиента Иванова Анна Сергеевна',
    exact: true,
  });
  await edit.hover();
  await expect(page.getByRole('tooltip')).toContainText(
    'Редактировать клиента',
  );
  await edit.click();
  const form = page.getByRole('dialog', {
    name: 'Редактировать клиента',
    exact: true,
  });
  for (const label of ['Адрес', 'Этаж', 'Лифт']) {
    await expect(form.getByLabel(label, { exact: true })).toHaveCount(0);
  }
  await expect(
    form.getByLabel('Серия и номер паспорта', { exact: true }),
  ).toHaveValue('4510 123456');
  await expect(
    form.getByLabel('Электронная почта', { exact: true }),
  ).toHaveValue('anna@example.ru');
  await expect(form.getByLabel('Кем выдан', { exact: true })).toHaveValue(
    'Тестовый отдел',
  );
  await form.getByLabel('Серия и номер паспорта', { exact: true }).fill('');
  await form.getByLabel('Электронная почта', { exact: true }).fill('');
  await form
    .getByLabel('Кем выдан', { exact: true })
    .fill('Новый тестовый отдел');
  await form.getByLabel('Имя', { exact: true }).fill('Мария');
  await form.getByLabel('Отчество', { exact: true }).fill('');
  api.fail('PATCH', `/api/v1/customers/${fixtureCustomer.id}`, {
    status: 500,
    message: 'Internal database failure',
  });
  await form
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(form.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос. Попробуйте ещё раз позже.',
  );
  await expect(form).not.toContainText('Internal database failure');
  await expect(form.getByLabel('Имя', { exact: true })).toHaveValue('Мария');
  await form.getByRole('alert').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath('client-edit.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('PATCH', `/api/v1/customers/${fixtureCustomer.id}`);
  await form
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Иванова Мария' }),
  ).toHaveCount(1);
  expect(api.mutations[0].body).toMatchObject({
    firstName: 'Мария',
    passportNumber: null,
    email: null,
    passportIssuedBy: 'Новый тестовый отдел',
    middleName: null,
  });
  await page
    .getByRole('button', {
      name: 'Редактировать клиента Иванова Мария',
      exact: true,
    })
    .click();
  await expect(
    form.getByLabel('Серия и номер паспорта', { exact: true }),
  ).toHaveValue('');
  await expect(
    form.getByLabel('Электронная почта', { exact: true }),
  ).toHaveValue('');
  await expect(form.getByLabel('Кем выдан', { exact: true })).toHaveValue(
    'Новый тестовый отдел',
  );
  await expect(form.getByLabel('Имя', { exact: true })).toHaveValue('Мария');
  await form.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  const create = page.getByRole('dialog', {
    name: 'Добавить клиента',
    exact: true,
  });
  await expect(create.getByLabel('Имя', { exact: true })).toHaveValue('');
  await create.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.getByRole('link', { name: 'Заказы', exact: true }).click();
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Редактировать заказ', exact: true }),
  ).toContainText('Иванова Мария');
});

test('client deletion confirms, blocks linked orders, preserves failures and refreshes the list', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/clients');
  const remove = page.getByRole('button', {
    name: 'Удалить клиента Иванова Анна Сергеевна',
    exact: true,
  });
  await expect(remove).toHaveText('');
  await remove.hover();
  await expect(page.getByRole('tooltip')).toContainText('Удалить клиента');
  await remove.click();
  const dialog = page.getByRole('dialog', {
    name: 'Удалить клиента?',
    exact: true,
  });
  await expect(dialog).toContainText('Иванова Анна Сергеевна');
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  expect(api.mutations).toEqual([]);
  await remove.click();
  await dialog
    .getByRole('button', { name: 'Удалить клиента', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Нельзя удалить клиента, у которого есть заказы.',
  );
  expect(api.customers).toHaveLength(1);
  expect(api.orders).toHaveLength(1);
  await page.screenshot({
    path: info.outputPath('client-delete-linked.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.orders = [];
  api.fail('DELETE', `/api/v1/customers/${fixtureCustomer.id}`, 'network');
  await dialog
    .getByRole('button', { name: 'Удалить клиента', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  api.recover('DELETE', `/api/v1/customers/${fixtureCustomer.id}`);
  await dialog
    .getByRole('button', { name: 'Удалить клиента', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByText('Клиентов пока нет', { exact: true }),
  ).toBeVisible();
  expect(api.mutations).toHaveLength(1);
  expect(api.mutations[0].method).toBe('DELETE');
});

test('deleting the last client on a page returns to the previous page', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.orders = [];
  api.customers = Array.from({ length: 26 }, (_, index) => ({
    ...fixtureCustomer,
    id: `client-${index}`,
    lastName: `Клиент${String(index).padStart(2, '0')}`,
  }));
  await page.goto('/clients');
  await page.getByLabel('Следующая страница', { exact: true }).click();
  await page
    .getByRole('button', {
      name: 'Удалить клиента Клиент25 Анна Сергеевна',
      exact: true,
    })
    .click();
  await page
    .getByRole('dialog', { name: 'Удалить клиента?', exact: true })
    .getByRole('button', { name: 'Удалить клиента', exact: true })
    .click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Клиент00' }),
  ).toHaveCount(1);
  await expect(page.getByText('Клиентов: 25', { exact: true })).toBeVisible();
});

test('client creation shares validation, recovers from failure and refreshes order lookup', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  api.allowMutations = true;
  await page.goto('/clients');
  await page
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  const form = page.getByRole('dialog', {
    name: 'Добавить клиента',
    exact: true,
  });
  await form
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  for (const error of [
    'Введите имя.',
    'Введите фамилию.',
    'Введите номер телефона.',
  ]) {
    await expect(form).toContainText(error);
  }
  expect(api.mutations).toEqual([]);
  await form.getByLabel('Имя', { exact: true }).fill('Иван');
  await form.getByLabel('Фамилия', { exact: true }).fill('Абрамов');
  await form.getByLabel('Отчество', { exact: true }).fill('Петрович');
  await form.getByLabel('Номер телефона', { exact: true }).fill('+79997654321');
  await form
    .getByLabel('Электронная почта', { exact: true })
    .fill('invalid-email');
  await form
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  await expect(form).toContainText(
    'Введите корректный адрес электронной почты.',
  );
  await form
    .getByLabel('Электронная почта', { exact: true })
    .fill(' client@example.ru ');
  await form
    .getByLabel('Серия и номер паспорта', { exact: true })
    .fill('45a10-1234567');
  await expect(
    form.getByLabel('Серия и номер паспорта', { exact: true }),
  ).toHaveValue('4510 123456');
  await page.screenshot({
    path: info.outputPath('client-passport-mask.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await form.getByLabel('Кем выдан', { exact: true }).fill('Тестовый отдел');
  api.fail('POST', '/api/v1/customers', {
    status: 500,
    message: 'Internal database failure',
  });
  await form
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  await expect(form.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос. Попробуйте ещё раз позже.',
  );
  await expect(form).not.toContainText('Internal database failure');
  await expect(form.getByLabel('Имя', { exact: true })).toHaveValue('Иван');
  await form.getByRole('alert').scrollIntoViewIfNeeded();
  await expect(
    form.getByRole('button', { name: 'Добавить клиента', exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: info.outputPath('client-create.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('POST', '/api/v1/customers');
  await form
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Абрамов Иван Петрович' }),
  ).toContainText('+7 (999) 765-43-21');
  expect(api.mutations[0].body).toMatchObject({
    email: 'client@example.ru',
    passportNumber: '4510 123456',
    passportIssuedBy: 'Тестовый отдел',
  });
  await page
    .getByRole('button', { name: 'Добавить клиента', exact: true })
    .click();
  await expect(form.getByLabel('Имя', { exact: true })).toHaveValue('');
  await form.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.getByRole('link', { name: 'Заказы', exact: true }).click();
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const order = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await order
    .getByRole('combobox', { name: 'Покупатель', exact: true })
    .fill('Абрамов');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Абрамов Иван Петрович · +7 (999) 765-43-21', { exact: true })
    .click();
  await expect(order).toContainText('Абрамов Иван Петрович');
});

test('clients empty state and Russian load error recover without backend data', async ({
  page,
  api,
}) => {
  api.customers = [];
  api.fail('GET', '/api/v1/customers/page', {
    status: 500,
    message: 'Internal database failure',
  });
  await page.goto('/clients');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить клиентов.',
    { timeout: 15000 },
  );
  await expect(page.getByRole('alert')).not.toContainText(
    'Internal database failure',
  );
  api.recover('GET', '/api/v1/customers/page');
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(
    page.getByText('Клиентов пока нет', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Клиентов: 0', { exact: true })).toBeVisible();
});

test('stale customer edits are rejected without losing form values', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  await page.goto('/clients');
  await page
    .getByRole('button', {
      name: 'Редактировать клиента Иванова Анна Сергеевна',
      exact: true,
    })
    .click();
  const form = page.getByRole('dialog', {
    name: 'Редактировать клиента',
    exact: true,
  });
  await form.getByLabel('Имя', { exact: true }).fill('Мария');
  api.customers[0] = {
    ...api.customers[0],
    firstName: 'Ольга',
    version: api.customers[0].version + 1,
    updatedAt: '2026-10-11T13:00:00.000Z',
  };
  await form
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(form.getByRole('alert')).toContainText(
    'Клиент уже изменён другим сотрудником.',
  );
  await expect(form.getByLabel('Имя', { exact: true })).toHaveValue('Мария');
  expect(api.mutations).toEqual([]);
});

test('clients filters search all pages, combine fields and reset', async ({
  page,
  api,
}, info) => {
  api.customers = Array.from({ length: 61 }, (_, index) => ({
    ...fixtureCustomer,
    id: `client-${index}`,
    lastName: `Клиент${String(index).padStart(2, '0')}`,
    phoneNumber: index === 60 ? '+79161234567' : '+79990000000',
    passportNumber: index === 60 ? '4510 123456' : null,
  }));
  api.customers.push({
    ...fixtureCustomer,
    id: 'legal',
    type: 'legalEntity',
    firstName: null,
    lastName: null,
    middleName: null,
    phoneNumber: null,
    legalName: 'ООО «Ромашка»',
    inn: '7701234567',
    kpp: '770101001',
  });
  await page.goto('/clients');
  await expect(page.getByText('Клиентов: 62', { exact: true })).toBeVisible();
  const filters = page.getByRole('region', { name: 'Фильтры', exact: true });
  const apply = filters.getByRole('button', { name: 'Применить' });
  const reset = filters.getByRole('button', { name: 'Сбросить', exact: true });
  const row = page.getByRole('row').filter({ hasText: 'Клиент60' });
  await page.getByLabel('Следующая страница', { exact: true }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Клиент25' }),
  ).toBeVisible();
  await filters.getByLabel('ФИО', { exact: true }).fill('  АННА Клиент60  ');
  await apply.click();
  await expect(row).toBeVisible();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByLabel('Предыдущая страница', { exact: true }),
  ).toBeDisabled();
  await reset.click();
  await expect(page.getByText('Клиентов: 62', { exact: true })).toBeVisible();
  await filters
    .getByLabel('Телефон', { exact: true })
    .fill('8 (916) 123-45-67');
  await expect(filters.getByLabel('Телефон', { exact: true })).toHaveValue(
    '+7 (916) 123-45-67',
  );
  await apply.click();
  await expect(row).toBeVisible();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await filters.getByLabel('Телефон', { exact: true }).fill('916');
  await expect(filters.getByLabel('Телефон', { exact: true })).toHaveValue(
    '+7 (916)',
  );
  await apply.click();
  await expect(row).toBeVisible();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await reset.click();
  await expect(page.getByText('Клиентов: 62', { exact: true })).toBeVisible();
  await filters
    .getByLabel('Серия и номер паспорта', { exact: true })
    .fill('4510123456');
  await expect(
    filters.getByLabel('Серия и номер паспорта', { exact: true }),
  ).toHaveValue('4510 123456');
  await apply.click();
  await expect(row).toBeVisible();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await filters
    .getByLabel('Серия и номер паспорта', { exact: true })
    .fill('4510');
  await apply.click();
  await expect(row).toBeVisible();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await filters.getByLabel('Телефон', { exact: true }).fill('00000000');
  await apply.click();
  await expect(
    page.getByText('Клиенты не найдены', { exact: true }),
  ).toBeVisible();
  await reset.click();
  await expect(page.getByText('Клиентов: 62', { exact: true })).toBeVisible();
  await filters.getByLabel('Тип клиента', { exact: true }).click();
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Юридическое лицо', { exact: true })
    .click();
  await apply.click();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'ООО «Ромашка»', exact: true }),
  ).toBeVisible();
  await filters.getByLabel('ИНН', { exact: true }).fill('770123');
  await filters.getByLabel('КПП', { exact: true }).fill('101001');
  await apply.click();
  await expect(page.getByText('Выбрано: 3', { exact: true })).toBeVisible();
  await expect(page.getByText('Клиентов: 1', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('clients-filters.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await filters.getByLabel('КПП', { exact: true }).fill('999');
  await apply.click();
  await expect(
    page.getByText('Клиенты не найдены', { exact: true }),
  ).toBeVisible();
  await filters.getByLabel('КПП', { exact: true }).fill('');
  await filters.getByLabel('ИНН', { exact: true }).fill('999');
  await apply.click();
  await expect(
    page.getByText('Клиенты не найдены', { exact: true }),
  ).toBeVisible();
  await reset.click();
  await expect(page.getByText('Клиентов: 62', { exact: true })).toBeVisible();
  await expect(filters.getByLabel('ИНН', { exact: true })).toBeEmpty();
  await filters.getByLabel('Тип клиента', { exact: true }).click();
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Физическое лицо', { exact: true })
    .click();
  await apply.click();
  await expect(page.getByText('Клиентов: 61', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'ООО «Ромашка»', exact: true }),
  ).toHaveCount(0);
});
