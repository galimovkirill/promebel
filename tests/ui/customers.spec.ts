import { fillOrderDeliveryRange } from './order-form';
import {
  test,
  expect,
  fixtureCustomer,
  fixtureOrder,
  fixtureShowroom,
} from './fixtures';

test('customer lookup, nested creation, validation and draft preservation', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const order = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await order.getByRole('combobox', { name: 'Салон', exact: true }).click();
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText(`${fixtureShowroom.name} (${fixtureShowroom.code})`, {
      exact: true,
    })
    .click();
  await fillOrderDeliveryRange(order);
  await order.getByLabel('Номер договора', { exact: true }).fill('НШ2901');
  await order.getByLabel('Стоимость изделия', { exact: true }).fill('50000');
  await order.getByLabel('Стоимость доставки', { exact: true }).fill('500');
  await order.getByLabel('Стоимость сборки', { exact: true }).fill('1000');
  await order.getByRole('tab', { name: 'Клиент', exact: true }).click();
  await order.getByLabel('Адрес', { exact: true }).fill('Москва, дом 10');
  await order.getByRole('spinbutton', { name: 'Этаж', exact: true }).fill('0');
  const selector = order.getByRole('combobox', {
    name: 'Покупатель',
    exact: true,
  });
  await selector.fill('Иванова');
  await expect.poll(() => api.customerSearches).toContain('Иванова');
  await page
    .locator('.ant-select-dropdown')
    .getByText('Иванова Анна Сергеевна · +7 (999) 123-45-67', { exact: true })
    .click();
  await expect(order).toContainText('Иванова Анна Сергеевна');
  await selector.fill('Новый покупатель');
  await expect(
    page.getByText('Покупатели не найдены', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Создать покупателя', exact: true })
    .click();
  const customer = page.getByRole('dialog', {
    name: 'Создать покупателя',
    exact: true,
  });
  await expect(customer.getByLabel('Имя', { exact: true })).toHaveAttribute(
    'placeholder',
    'Например, Иван',
  );
  await expect(customer.getByLabel('Фамилия', { exact: true })).toHaveAttribute(
    'placeholder',
    'Например, Иванов',
  );
  await expect(
    customer.getByLabel('Отчество', { exact: true }),
  ).toHaveAttribute('placeholder', 'Например, Иванович');
  await customer.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(customer).not.toBeVisible();
  await order.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(order.getByLabel('Номер договора', { exact: true })).toHaveValue(
    'НШ2901',
  );
  await order.getByRole('tab', { name: 'Клиент', exact: true }).click();
  await selector.press('ArrowDown');
  await page
    .getByRole('button', { name: 'Создать покупателя', exact: true })
    .click();
  await customer
    .getByRole('button', { name: 'Создать покупателя', exact: true })
    .click();
  await expect(customer).toContainText('Введите имя.');
  await expect(customer).toContainText('Введите фамилию.');
  await expect(customer).toContainText('Введите номер телефона.');
  expect(api.mutations).toEqual([]);
  for (const label of ['Адрес', 'Этаж', 'Лифт']) {
    await expect(customer.getByLabel(label, { exact: true })).toHaveCount(0);
  }
  await customer.getByLabel('Имя', { exact: true }).fill('Иван');
  await customer.getByLabel('Фамилия', { exact: true }).fill('Петров');
  await customer.getByLabel('Номер телефона', { exact: true }).fill('123');
  await customer
    .getByRole('button', { name: 'Создать покупателя', exact: true })
    .click();
  await expect(customer).toContainText(
    'Введите российский номер телефона полностью.',
  );
  await customer
    .getByLabel('Номер телефона', { exact: true })
    .fill('+7 (999) 765-43-21');
  await customer
    .getByLabel('Электронная почта', { exact: true })
    .fill('ivan@example.ru');
  await customer
    .getByLabel('Серия и номер паспорта', { exact: true })
    .fill('45a10-1234567');
  await expect(
    customer.getByLabel('Серия и номер паспорта', { exact: true }),
  ).toHaveValue('4510 123456');
  await page.screenshot({
    path: info.outputPath('customer-passport-mask.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await customer
    .getByLabel('Кем выдан', { exact: true })
    .fill('Тестовый отдел');
  api.fail('POST', '/api/v1/customers', {
    status: 500,
    message: 'Internal database failure',
  });
  await customer
    .getByRole('button', { name: 'Создать покупателя', exact: true })
    .click();
  await expect(customer.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос. Попробуйте ещё раз позже.',
  );
  await expect(customer).not.toContainText('Internal database failure');
  await expect(customer.getByLabel('Имя', { exact: true })).toHaveValue('Иван');
  await expect(
    customer.getByRole('button', { name: 'Создать покупателя', exact: true }),
  ).toBeInViewport();
  await expect(
    customer.getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeInViewport();
  await customer.getByRole('alert').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath('customer-create.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('POST', '/api/v1/customers');
  await customer
    .getByRole('button', { name: 'Создать покупателя', exact: true })
    .click();
  await expect(customer).not.toBeVisible();
  await expect(order).toContainText('Петров Иван');
  await order.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(order.getByLabel('Номер договора', { exact: true })).toHaveValue(
    'НШ2901',
  );
  await expect(
    order.getByLabel('Стоимость изделия', { exact: true }),
  ).toHaveValue('50.000');
  await page.screenshot({
    path: info.outputPath('order-customer.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await order
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(order).not.toBeVisible();
  expect(api.mutations.map((mutation) => mutation.path)).toEqual([
    '/api/v1/customers',
    '/api/v1/orders',
  ]);
  expect(api.mutations[1].body?.customerId).toBe(api.customers[1].id);
  expect(api.orders[0].customer?.firstName).toBe('Иван');
  expect(api.orders[0]).toMatchObject({
    address: 'Москва, дом 10',
    floor: 0,
    elevator: null,
  });
  for (const key of ['address', 'floor', 'elevator'])
    expect(api.mutations[0].body).not.toHaveProperty(key);
  expect(api.mutations[0].body).toMatchObject({
    email: 'ivan@example.ru',
    passportNumber: '4510 123456',
    passportIssuedBy: 'Тестовый отдел',
  });
  expect(api.orders[0].customer).toMatchObject({
    email: 'ivan@example.ru',
    passportNumber: '4510 123456',
    passportIssuedBy: 'Тестовый отдел',
  });
});

test('customer lookup failure recovers; editing keeps its selected customer across searches', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.fail('GET', '/api/v1/customers', 'network');
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${fixtureOrder.contractNumber}`,
      exact: true,
    })
    .click();
  const order = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  const customerGroup = order.getByRole('region', {
    name: 'Клиент',
    exact: true,
  });
  await expect(customerGroup.getByRole('alert')).toContainText(
    'Не удалось загрузить покупателей.',
    { timeout: 15000 },
  );
  await expect(customerGroup).toContainText('Иванова Анна Сергеевна');
  api.recover('GET', '/api/v1/customers');
  await customerGroup
    .getByRole('button', { name: 'Повторить', exact: true })
    .click();
  await expect(customerGroup.getByRole('alert')).toHaveCount(0);
  await order
    .getByRole('combobox', { name: 'Покупатель', exact: true })
    .fill('Никого');
  await expect.poll(() => api.customerSearches).toContain('Никого');
  await order
    .getByRole('combobox', { name: 'Покупатель', exact: true })
    .press('Escape');
  await expect(customerGroup).toContainText('Иванова Анна Сергеевна');
  await order
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(order).not.toBeVisible();
  expect(api.mutations[0].body?.customerId).toBe(fixtureCustomer.id);
});
