import { expect, test } from '@playwright/test';

// The Russian interface must not depend on the browser language.
test.use({ locale: 'en-US' });

test('Russian user administration and orders for every employee role', async ({
  page,
}) => {
  test.setTimeout(90000);
  const adminEmail = process.env.E2E_ADMIN_EMAIL;
  const adminPassword = process.env.E2E_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword)
    throw new Error(
      'Provide E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD for a dedicated test database.',
    );
  const suffix = Date.now();
  const designerEmail = `designer-${suffix}@example.test`;
  const newAdminEmail = `admin-${suffix}@example.test`;
  const technologistEmail = `technologist-${suffix}@example.test`;
  const password = 'Browser-test-password-42';
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));

  await page.goto('/admin/users');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveTitle('Промебель — управление фабрикой');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(
    page.getByText('Введите электронную почту.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Введите пароль.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', {
      name: /регистрация|зарегистрироваться|register|sign up/i,
    }),
  ).toHaveCount(0);
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill('invalid-email');
  await page.getByLabel('Пароль', { exact: true }).fill(adminPassword);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(
    page.getByText('Введите корректный адрес электронной почты.', {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel('Электронная почта', { exact: true }).fill(adminEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(adminPassword);
  await page
    .getByRole('button', { name: 'Показать пароль', exact: true })
    .click();
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveAttribute(
    'type',
    'text',
  );
  await page
    .getByRole('button', { name: 'Скрыть пароль', exact: true })
    .click();
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveAttribute(
    'type',
    'password',
  );

  await page.route('**/api/v1/auth/login', (route) => route.abort('failed'));
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.locator('.form-alert')).toContainText(
    'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.',
  );
  await page.unroute('**/api/v1/auth/login');

  // Keep this check independent of the real login rate limit.
  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Invalid email or password.' }),
    });
  });
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.locator('.form-alert')).toContainText(
    'Неверная электронная почта или пароль.',
  );
  await expect(
    page.getByText('Invalid email or password.', { exact: true }),
  ).toHaveCount(0);
  await page.unroute('**/api/v1/auth/login');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users/);
  await expect(
    page.getByRole('heading', { name: 'Пользователи', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Дата создания', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('25 / стр.', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Записей на странице', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Предыдущая страница', exact: true }),
  ).toBeDisabled();
  const usersResponse = await page.request.get(
    '/api/v1/users?page=1&pageSize=25',
  );
  expect(usersResponse.ok()).toBeTruthy();
  const users = await usersResponse.json();
  const dateCell = page
    .getByRole('row')
    .filter({
      has: page.getByRole('cell', { name: users.data[0].email, exact: true }),
    })
    .getByRole('cell')
    .last();
  await expect(dateCell).toContainText(
    new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' }).format(
      new Date(users.data[0].createdAt),
    ),
  );

  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .click();
  await page.getByLabel('ФИО').fill('Повторный пользователь');
  await page.getByLabel('Электронная почта', { exact: true }).fill(adminEmail);
  await page.getByLabel('Пароль', { exact: true }).fill('short');
  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .last()
    .click();
  await expect(
    page.getByText('Пароль должен содержать не менее 8 символов.', {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .last()
    .click();
  await expect(page.locator('.form-alert')).toContainText(
    'Пользователь с такой электронной почтой уже существует.',
  );
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();

  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .click();
  await page.getByLabel('ФИО').fill('Тестовый Дизайнер');
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill(designerEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .last()
    .click();
  await expect(
    page.getByRole('cell', { name: designerEmail, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Пользователь создан и уже может войти в систему.', {
      exact: true,
    }),
  ).toBeVisible();

  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .click();
  await page.getByLabel('ФИО').fill('Тестовый Администратор');
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill(newAdminEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByLabel('Роль', { exact: true }).press('ArrowDown');
  await page.getByTitle('Администратор', { exact: true }).click();
  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .last()
    .click();
  await expect(
    page.getByRole('cell', { name: newAdminEmail, exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: 'test-results/admin-users.png',
    fullPage: true,
    animations: 'disabled',
  });

  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .click();
  await page.getByLabel('ФИО').fill('Тестовый Технолог');
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill(technologistEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByLabel('Роль', { exact: true }).press('ArrowDown');
  await page.getByTitle('Технолог', { exact: true }).click();
  await page
    .getByRole('button', { name: 'Создать пользователя', exact: true })
    .last()
    .click();
  await expect(
    page.getByRole('cell', { name: technologistEmail, exact: true }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Заказы', exact: true }).click();
  await expect(page).toHaveURL(/\/orders/);
  await expect(
    page.getByRole('heading', { name: 'Заказы', exact: true }),
  ).toBeVisible();
  for (const column of [
    'Номер договора',
    'Статус',
    'Технолог',
    'Дизайнер',
    'Дата и время установки',
    'Стоимость изделия',
    'Стоимость услуг',
    'Действия',
  ]) {
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
    ).toBeVisible();
  }
  for (const column of ['Стоимость доставки', 'Стоимость сборки'])
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
    ).toHaveCount(0);
  await expect(
    page.getByText('Заказов пока нет. Создайте первый заказ.', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const orderDialog = page.getByRole('dialog', { name: 'Создать заказ' });
  await orderDialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(
    orderDialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveAttribute('placeholder', 'Например, НШ2801');
  await expect(
    orderDialog.getByLabel('Стоимость услуг', { exact: true }),
  ).toHaveCount(0);
  await expect(
    orderDialog.getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeVisible();
  await expect(
    orderDialog.getByRole('button', {
      name: /Close|Increase Value|Decrease Value/,
    }),
  ).toHaveCount(0);
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  for (const text of [
    'Введите номер договора.',
    'Введите стоимость изделия.',
    'Введите стоимость доставки.',
    'Введите стоимость сборки.',
  ]) {
    await expect(orderDialog.getByText(text, { exact: true })).toBeVisible();
  }
  await orderDialog
    .getByLabel('Номер договора', { exact: true })
    .fill(`Д-${suffix}`);
  await orderDialog
    .getByRole('checkbox', { name: 'Рассрочка', exact: true })
    .check();
  await orderDialog.getByLabel('Срок рассрочки', { exact: true }).fill('4');
  await expect(
    orderDialog.getByText(`Номер договора: Д-${suffix}/Р`, { exact: true }),
  ).toBeVisible();
  await orderDialog
    .getByRole('checkbox', { name: 'Рассрочка', exact: true })
    .uncheck();
  await expect(
    orderDialog.getByText(`Номер договора: Д-${suffix}/Р`, { exact: true }),
  ).toHaveCount(0);
  await orderDialog
    .getByRole('checkbox', { name: 'Рассрочка', exact: true })
    .check();
  await orderDialog.getByLabel('Срок рассрочки', { exact: true }).fill('4');
  await orderDialog
    .getByLabel('Стоимость изделия', { exact: true })
    .fill('5000');
  await expect(
    orderDialog.getByLabel('Стоимость изделия', { exact: true }),
  ).toHaveValue('5.000');
  await orderDialog
    .getByLabel('Стоимость изделия', { exact: true })
    .fill('500000');
  await expect(
    orderDialog.getByLabel('Стоимость изделия', { exact: true }),
  ).toHaveValue('500.000');
  await orderDialog
    .getByLabel('Стоимость сборки', { exact: true })
    .fill('5000,25');
  await orderDialog
    .getByLabel('Стоимость изделия', { exact: true })
    .fill('125000,50');
  await orderDialog
    .getByLabel('Стоимость доставки', { exact: true })
    .fill('1250,999');
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    orderDialog.getByText(
      'Введите сумму от 0 до 9 999 999 999,99 ₽ с точностью до копеек.',
      { exact: true },
    ),
  ).toBeVisible();
  await orderDialog
    .getByLabel('Стоимость доставки', { exact: true })
    .fill('1250,99');
  for (const label of [
    'Статус',
    'Технолог',
    'Дизайнер',
    'Дата и время установки',
  ]) {
    await expect(orderDialog.getByLabel(label, { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('columnheader', { name: label, exact: true }),
    ).toHaveCount(0);
  }

  await page.route('**/api/v1/orders', (route) =>
    route.request().method() === 'POST'
      ? route.abort('failed')
      : route.continue(),
  );
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(orderDialog.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  await expect(
    orderDialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue(`Д-${suffix}`);
  await page.unroute('**/api/v1/orders');
  await page.route('**/api/v1/orders', async (route) => {
    if (route.request().method() === 'POST')
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Invalid order data.' }),
      });
    else await route.continue();
  });
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(orderDialog.getByRole('alert')).toContainText(
    'Проверьте данные заказа и попробуйте ещё раз.',
  );
  await expect(
    page.getByText('Invalid order data.', { exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: 'test-results/order-form.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.unroute('**/api/v1/orders');
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(orderDialog).not.toBeVisible();
  await expect(page.getByText('Заказ создан.', { exact: true })).toBeVisible();
  const orderRow = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: `Д-${suffix}/Р`, exact: true }),
  });
  const storedOrders = await (await page.request.get('/api/v1/orders')).json();
  const savedOrder = storedOrders.data.find(
    (order: { contractNumber: string }) =>
      order.contractNumber === `Д-${suffix}/Р`,
  );
  expect(savedOrder.hasInstallment).toBe(true);
  expect(savedOrder.installmentPeriod).toBe(4);
  expect(savedOrder.installmentSum).toBe('62500.25');
  expect(savedOrder.installmentMonthlyPayment).toBe('15625.06');
  expect(savedOrder.productCost).toBe('125000.50');
  expect(savedOrder.deliveryCost).toBe('1250.99');
  expect(savedOrder.assemblyCost).toBe('5000.25');
  expect(savedOrder.servicesCost).toBe('6251.24');
  for (const field of [
    'status',
    'designer',
    'technologist',
    'installationAt',
  ]) {
    expect(savedOrder).not.toHaveProperty(field);
  }
  await expect(orderRow).toContainText(
    new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'RUB',
    }).format(125000.5),
  );
  await expect(orderRow).toContainText(
    new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'RUB',
    }).format(6251.24),
  );
  await page.reload();
  await expect(orderRow).toBeVisible();
  const editAction = orderRow.getByRole('button', {
    name: /Редактировать заказ/,
  });
  const actionsWidth = await page
    .getByRole('columnheader', { name: 'Действия', exact: true })
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(actionsWidth).toBeLessThanOrEqual(110);
  const deleteAction = orderRow.getByRole('button', { name: /Удалить заказ/ });
  for (const action of [editAction, deleteAction]) {
    await expect(action).toHaveText('');
    await expect(action.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  }
  await editAction.hover();
  await expect(
    page.getByRole('tooltip', { name: 'Редактировать заказ', exact: true }),
  ).toBeVisible();
  await deleteAction.hover();
  await expect(
    page.getByRole('tooltip', { name: 'Удалить заказ', exact: true }),
  ).toBeVisible();
  await page.getByRole('heading', { name: 'Заказы', exact: true }).hover();
  await page.screenshot({
    path: 'test-results/orders.png',
    fullPage: true,
    animations: 'disabled',
  });
  const editDialog = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await orderRow
    .getByRole('button', {
      name: `Редактировать заказ Д-${suffix}/Р`,
      exact: true,
    })
    .click();
  await editDialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(
    editDialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue(`Д-${suffix}`);
  await expect(
    editDialog.getByRole('checkbox', { name: 'Рассрочка', exact: true }),
  ).toBeChecked();
  await expect(
    editDialog.getByLabel('Стоимость изделия', { exact: true }),
  ).toHaveValue(/125\.000,50?/);
  await editDialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await orderRow.getByRole('button', { name: /Редактировать заказ/ }).click();
  await editDialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await editDialog
    .getByLabel('Стоимость доставки', { exact: true })
    .fill('0,10');
  await editDialog.getByLabel('Стоимость сборки', { exact: true }).fill('0,20');
  const orderUrl = `**/api/v1/orders/${savedOrder.id}`;
  await page.route(orderUrl, (route) => route.abort());
  await editDialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(editDialog.getByRole('alert')).toContainText(
    'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.',
  );
  await expect(
    editDialog.getByLabel('Стоимость доставки', { exact: true }),
  ).toHaveValue(/0,10?/);
  await page.unroute(orderUrl);
  await page.route(orderUrl, (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        message: 'Order has changed. Reload before editing.',
      }),
    }),
  );
  await editDialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(editDialog.getByRole('alert')).toContainText(
    'Заказ уже изменён другим сотрудником. Закройте форму, обновите список и откройте заказ снова.',
  );
  await expect(editDialog).not.toContainText('Order has changed');
  await page.unroute(orderUrl);
  await editDialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(editDialog).not.toBeVisible();
  await expect(
    page.getByText('Заказ обновлён.', { exact: true }),
  ).toBeVisible();
  await expect(orderRow).toContainText(
    new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'RUB',
    }).format(0.3),
  );
  const editedOrder = await (
    await page.request.get(`/api/v1/orders/${savedOrder.id}`)
  ).json();
  expect(editedOrder.servicesCost).toBe('0.30');
  expect(editedOrder.version).toBe(1);
  const csrfToken = (await (await page.request.get('/api/v1/auth/csrf')).json())
    .csrfToken;
  const temporary = await page.request.post('/api/v1/orders', {
    headers: { 'X-CSRF-Token': csrfToken },
    data: {
      contractNumber: `Удаление-${suffix}`,
      productCost: '0',
      deliveryCost: '0',
      assemblyCost: '0',
    },
  });
  expect(temporary.status()).toBe(201);
  const temporaryOrder = await temporary.json();
  await page.reload();
  const deleteRow = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: `Удаление-${suffix}`, exact: true }),
  });
  await deleteRow.getByRole('button', { name: /Удалить заказ/ }).click();
  const deleteDialog = page.getByRole('dialog', {
    name: 'Удалить заказ',
    exact: true,
  });
  await expect(deleteDialog).toContainText(
    `Заказ «Удаление-${suffix}» будет удалён.`,
  );
  await deleteDialog
    .getByRole('button', { name: 'Отмена', exact: true })
    .click();
  await expect(deleteRow).toBeVisible();
  await deleteRow.getByRole('button', { name: /Удалить заказ/ }).click();
  await page.route(`**/api/v1/orders/${temporaryOrder.id}`, (route) =>
    route.abort(),
  );
  await deleteDialog
    .getByRole('button', { name: 'Удалить', exact: true })
    .click();
  await expect(deleteDialog.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  await expect(deleteRow).toBeVisible();
  await page.unroute(`**/api/v1/orders/${temporaryOrder.id}`);
  await deleteDialog
    .getByRole('button', { name: 'Удалить', exact: true })
    .click();
  await expect(deleteDialog).not.toBeVisible();
  await expect(page.getByText('Заказ удалён.', { exact: true })).toBeVisible();
  await expect(deleteRow).toHaveCount(0);
  expect(
    (await page.request.get(`/api/v1/orders/${temporaryOrder.id}`)).status(),
  ).toBe(404);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await orderDialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(
    orderDialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue('');
  await expect(
    orderDialog.getByLabel('Стоимость изделия', { exact: true }),
  ).toHaveValue('');
  await orderDialog
    .getByLabel('Номер договора', { exact: true })
    .fill(`Д-${suffix}/Р`);
  await expect(
    orderDialog.getByRole('checkbox', { name: 'Рассрочка', exact: true }),
  ).not.toBeChecked();
  await orderDialog
    .getByRole('checkbox', { name: 'Рассрочка', exact: true })
    .check();
  await orderDialog.getByLabel('Срок рассрочки', { exact: true }).fill('4');
  for (const label of [
    'Стоимость изделия',
    'Стоимость доставки',
    'Стоимость сборки',
  ])
    await orderDialog.getByLabel(label, { exact: true }).fill('0');
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(orderDialog.getByRole('alert')).toContainText(
    'Заказ с таким номером договора уже существует. Укажите другой номер.',
  );
  await expect(
    orderDialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue(`Д-${suffix}/Р`);
  await page.screenshot({
    path: 'test-results/order-form-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  await orderDialog
    .getByRole('button', { name: 'Отмена', exact: true })
    .click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route('**/api/v1/orders?*', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Database unavailable' }),
    }),
  );
  await page.reload();
  await expect(
    page.getByText('Не удалось загрузить заказы. Попробуйте ещё раз.', {
      exact: true,
    }),
  ).toBeVisible({ timeout: 15000 });
  await expect(
    page.getByText('Database unavailable', { exact: true }),
  ).toHaveCount(0);
  await page.unroute('**/api/v1/orders?*');
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(orderRow).toBeVisible();

  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill(designerEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(
    page.getByText('Тестовый Дизайнер', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Рабочая область сотрудника')).toBeEmpty();
  await expect(
    page.getByRole('button', { name: 'Создать пользователя' }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByText('Тестовый Дизайнер', { exact: true }),
  ).toBeVisible();
  await page.goto('/admin/users');
  await expect(page).toHaveURL(/\/workspace$/);
  const forbidden = await page.request.get('/api/v1/users');
  expect(forbidden.status()).toBe(403);
  await page.getByRole('link', { name: 'Заказы', exact: true }).click();
  await expect(orderRow).toBeVisible();
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await orderDialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await orderDialog
    .getByLabel('Номер договора', { exact: true })
    .fill(`Дизайнер-${suffix}`);
  await orderDialog.getByLabel('Стоимость изделия', { exact: true }).fill('0');
  await orderDialog.getByLabel('Стоимость доставки', { exact: true }).fill('0');
  await orderDialog.getByLabel('Стоимость сборки', { exact: true }).fill('0');
  await orderDialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const designerOrder = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: `Дизайнер-${suffix}`, exact: true }),
  });
  await expect(designerOrder).toContainText('Ожидает распределения');
  await expect(designerOrder).toContainText('Не назначен');
  await expect(designerOrder).toContainText('Не назначена');
  await expect(page.getByRole('button', { name: /Удалить заказ/ })).toHaveCount(
    0,
  );
  const designerCsrf = (
    await (await page.request.get('/api/v1/auth/csrf')).json()
  ).csrfToken;
  expect(
    (
      await page.request.delete(`/api/v1/orders/${savedOrder.id}`, {
        headers: { 'X-CSRF-Token': designerCsrf },
      })
    ).status(),
  ).toBe(403);
  await designerOrder
    .getByRole('button', { name: /Редактировать заказ/ })
    .click();
  await editDialog
    .getByLabel('Стоимость доставки', { exact: true })
    .fill('1000');
  await editDialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(editDialog).not.toBeVisible();
  await expect(designerOrder).toContainText(
    new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'RUB',
    }).format(1000),
  );
  await page.screenshot({
    path: 'test-results/designer-workspace.png',
    fullPage: true,
    animations: 'disabled',
  });

  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill(newAdminEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users/);
  await page.getByRole('button', { name: 'Выйти' }).click();
  await page
    .getByLabel('Электронная почта', { exact: true })
    .fill(technologistEmail);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.getByRole('link', { name: 'Заказы', exact: true }).click();
  await expect(orderRow).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Пользователи', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Создать заказ', exact: true }),
  ).toHaveCount(0);
  await expect((await page.request.get('/api/v1/users')).status()).toBe(403);
  await expect(page.getByRole('button', { name: /Удалить заказ/ })).toHaveCount(
    0,
  );
  await orderRow.getByRole('button', { name: /Редактировать заказ/ }).click();
  await editDialog.getByLabel('Стоимость сборки', { exact: true }).fill('100');
  await editDialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(editDialog).not.toBeVisible();
  const technicianEdit = await (
    await page.request.get(`/api/v1/orders/${savedOrder.id}`)
  ).json();
  expect(technicianEdit.assemblyCost).toBe('100.00');
  expect(technicianEdit.servicesCost).toBe('100.10');
  expect(browserErrors).toEqual([]);
});
