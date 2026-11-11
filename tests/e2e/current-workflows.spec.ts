import { expect, test, type Page } from '@playwright/test';

type EmployeeRole = 'designer';

const roleLabels: Record<'admin' | EmployeeRole, string> = {
  admin: 'Администратор',
  designer: 'Дизайнер',
};

const employeeRoles = Object.keys(roleLabels).filter(
  (role): role is EmployeeRole => role !== 'admin',
);

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Электронная почта', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Меню пользователя:/ }),
  ).toBeVisible();
  const welcome = page.getByRole('dialog', {
    name: 'Добро пожаловать в «Промебель»',
  });
  await welcome.waitFor({ state: 'visible', timeout: 2_000 }).catch(() => {});
  if (await welcome.isVisible())
    await welcome.getByRole('button', { name: 'Пропустить' }).click();
}

async function csrfToken(page: Page) {
  const response = await page.request.get('/api/v1/auth/csrf');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { csrfToken: string }).csrfToken;
}

async function post(page: Page, path: string, token: string, data: unknown) {
  const response = await page.request.post(path, {
    headers: { 'X-CSRF-Token': token },
    data,
  });
  if (response.status() !== 201)
    throw new Error(
      `POST ${path} returned ${response.status()}: ${await response.text()}`,
    );
  return response.json() as Promise<Record<string, unknown>>;
}

async function assertOrderPermissions(
  page: Page,
  role: 'admin' | EmployeeRole,
  contractNumber: string,
) {
  await page.goto('/orders');
  await expect(page.locator('.role-tag')).toHaveText(roleLabels[role]);
  await expect(
    page.getByRole('cell', { name: contractNumber, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: `Редактировать заказ ${contractNumber}`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Создать заказ', exact: true }),
  ).toHaveCount(['admin', 'designer'].includes(role) ? 1 : 0);
  await expect(
    page.getByRole('button', {
      name: `Удалить заказ ${contractNumber}`,
      exact: true,
    }),
  ).toHaveCount(role === 'admin' ? 1 : 0);

  await page.goto('/clients');
  await expect(
    page.getByRole('button', { name: 'Добавить клиента', exact: true }),
  ).toBeVisible();

  if (role === 'admin') {
    await page.goto('/users');
    await expect(
      page.getByRole('heading', { name: 'Сотрудники', exact: true }),
    ).toBeVisible();
  } else {
    await page.goto('/users');
    await expect(page).toHaveURL(/\/orders$/);
  }
}

test.use({ locale: 'en-US' });

test('current order workflow and both supported employee roles', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const adminEmail = process.env.E2E_ADMIN_EMAIL;
  const adminPassword = process.env.E2E_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword)
    throw new Error(
      'Provide E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD for a dedicated test database.',
    );

  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');

  await login(page, adminEmail, adminPassword);
  const token = await csrfToken(page);
  const suffix = Date.now();
  const employeePassword = 'Browser-test-password-42';
  const accounts = new Map<EmployeeRole, string>();

  for (const role of employeeRoles) {
    const email = `${role}-${suffix}@example.test`;
    accounts.set(role, email);
    await post(page, '/api/v1/users', token, {
      firstName: 'Сотрудник',
      lastName: `Тестовый ${roleLabels[role]}`,
      email,
      password: employeePassword,
      role,
    });
  }

  const customer = await post(page, '/api/v1/customers', token, {
    type: 'individual',
    firstName: 'Анна',
    lastName: 'Тестовая',
    middleName: null,
    phoneNumber: '+7 900 000-00-00',
    email: `customer-${suffix}@example.test`,
    passportNumber: null,
    passportIssuedBy: null,
  });
  const orderNumber = `E2E-${suffix}`;
  const contractNumber = `${orderNumber}/Р`;
  const showroom = await post(page, '/api/v1/showrooms', token, {
    code: `E2E-${suffix}`,
    name: 'Тестовый салон',
  });
  const order = await post(page, '/api/v1/orders', token, {
    hasFurniture: true,
    customerId: customer.id,
    showroomId: showroom.id,
    contractNumber: orderNumber,
    productionDays: 25,
    productCost: '125000.50',
    prepayment: '62500.25',
    productType: 'cabinetFurniture',
    deliveryDateFrom: '2026-11-08',
    deliveryDateTo: '2026-11-15',
    deliveryCost: '1250.99',
    assemblyCost: '5000.25',
    liftingCost: '1250.00',
    hasInstallment: true,
    installmentPeriod: 4,
    mattresses: [],
  });
  expect(order.number).toBe(orderNumber);
  expect(order.contractNumber).toBe(contractNumber);

  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${contractNumber}`,
      exact: true,
    })
    .click();
  const edit = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await edit.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await edit
    .getByRole('button', { name: 'Добавить договор на матрас', exact: true })
    .click();
  for (const [label, value] of [
    ['Серия', 'Optimal'],
    ['Модель', 'Clipper'],
    ['Ширина (мм)', '800'],
    ['Длина (мм)', '1900'],
    ['Чехол', 'Жаккард'],
  ]) {
    const control = edit.getByRole('combobox', { name: label, exact: true });
    await expect(control).toBeEnabled();
    await control.press('ArrowDown');
    await page
      .locator('.ant-select-dropdown:visible .ant-select-item-option-content')
      .filter({ hasText: new RegExp(`^${value}$`) })
      .click();
    await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
  }
  await expect(edit.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
  await expect(
    edit.getByLabel('Цена за единицу', { exact: true }),
  ).toHaveAttribute('readonly', '');
  await edit.getByLabel('Предоплата за матрас', { exact: true }).fill('5000');
  const saving = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.url().endsWith(`/api/v1/orders/${order.id}`),
  );
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  const saved = await saving;
  expect(saved.status()).toBe(200);
  const savedOrder = await saved.json();
  expect(
    savedOrder.contracts.find(
      (contract: { kind: string }) => contract.kind === 'mattress',
    ).mattressDetails,
  ).toMatchObject({
    catalogueVariantId: expect.any(String),
    modelName: 'Clipper',
    modelDescription: expect.any(String),
    series: 'Optimal',
    widthMm: 800,
    lengthMm: 1900,
    cover: 'Жаккард',
    quantity: 1,
    unitPrice: '15850.00',
  });
  await expect(edit).not.toBeVisible();
  await page.reload();
  for (const column of [
    'Номер договора',
    'Стоимость',
    'Оплачено',
    'Дизайнер',
    'Действия',
  ])
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
    ).toBeVisible();
  for (const removedColumn of [
    'Дата оформления',
    'Статус',
    'Технолог',
    'Дата и время установки',
  ])
    await expect(
      page.getByRole('columnheader', { name: removedColumn, exact: true }),
    ).toHaveCount(0);

  await assertOrderPermissions(page, 'admin', contractNumber);

  for (const role of employeeRoles) {
    await page.getByRole('button', { name: /Меню пользователя:/ }).click();
    await page.getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await login(page, accounts.get(role)!, employeePassword);
    await assertOrderPermissions(page, role, contractNumber);
  }
});
