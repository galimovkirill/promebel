import { selectOrderAssignments } from './order-form';
import { test, expect, fixtureOrder } from './fixtures';

for (const scenario of [
  { label: 'Нет', value: 'none', floor: '-1' },
  { label: 'Не грузовой', value: 'passenger', floor: '0' },
  { label: 'Грузовой', value: 'freight', floor: '5' },
  { label: 'Грузовой', value: null, floor: null },
] as const) {
  test(`order delivery fields validate and save: ${scenario.value ?? 'unknown'} elevator`, async ({
    page,
    api,
  }, info) => {
    api.allowMutations = true;
    await page.goto('/orders');
    await page
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    const order = page.getByRole('dialog', {
      name: 'Создать заказ',
      exact: true,
    });
    await selectOrderAssignments(page, order);
    await order.getByRole('tab', { name: 'Заказ', exact: true }).click();
    await order
      .getByLabel('Номер договора', { exact: true })
      .fill('Доставка-1');
    for (const label of [
      'Стоимость изделия',
      'Стоимость доставки',
      'Стоимость сборки',
    ]) {
      await order.getByLabel(label, { exact: true }).fill('0');
    }
    await order.getByRole('tab', { name: 'Клиент', exact: true }).click();
    await order.getByLabel('Адрес', { exact: true }).fill('  Москва, дом 10  ');
    const floor = order.getByRole('spinbutton', { name: 'Этаж', exact: true });
    await floor.fill('5,5');
    await order
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    await expect(order).toContainText('Введите целый номер этажа.');
    expect(api.mutations).toEqual([]);
    await floor.fill(scenario.floor ?? '');
    await order.getByRole('combobox', { name: 'Лифт', exact: true }).click();
    for (const label of ['Нет', 'Грузовой', 'Не грузовой']) {
      await expect(
        page
          .locator('.ant-select-dropdown:visible')
          .getByText(label, { exact: true }),
      ).toBeVisible();
    }
    await page
      .locator('.ant-select-dropdown:visible')
      .getByText(scenario.label, { exact: true })
      .click();
    if (scenario.value == null) {
      await order.getByLabel('Очистить тип лифта', { exact: true }).click();
      await order.getByLabel('Адрес', { exact: true }).fill('   ');
    }
    api.fail('POST', '/api/v1/orders', 'network');
    await order
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    await expect(order.getByRole('alert')).toContainText(
      'Нет связи с сервером.',
    );
    await expect(floor).toHaveValue(scenario.floor ?? '');
    await order.getByLabel('Адрес', { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath('order-delivery.png'),
      fullPage: true,
      animations: 'disabled',
    });
    api.recover('POST', '/api/v1/orders');
    await order
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    await expect(order).not.toBeVisible();
    expect(api.mutations[0].body).toMatchObject({
      address: scenario.value == null ? null : 'Москва, дом 10',
      floor: scenario.floor == null ? null : Number(scenario.floor),
      elevator: scenario.value,
    });
  });
}

test('order delivery editing loads, clears, and preserves details when customer changes', async ({
  page,
  api,
}) => {
  api.role = 'designer';
  api.allowMutations = true;
  api.orders[0] = {
    ...fixtureOrder,
    address: 'Москва',
    floor: 0,
    elevator: 'freight',
  };
  await page.goto('/orders');
  const edit = page.getByRole('button', {
    name: `Редактировать заказ ${fixtureOrder.contractNumber}`,
    exact: true,
  });
  await edit.click();
  const order = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await expect(order.getByLabel('Адрес', { exact: true })).toHaveValue(
    'Москва',
  );
  await expect(
    order.getByRole('spinbutton', { name: 'Этаж', exact: true }),
  ).toHaveValue('0');
  await expect(
    order.getByRole('region', { name: 'Клиент', exact: true }),
  ).toContainText('Грузовой');
  await order.getByLabel('Снять выбор покупателя', { exact: true }).click();
  await order
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(
    order
      .locator('#customerId_help')
      .getByText('Выберите покупателя', { exact: true }),
  ).toBeVisible();
  expect(api.mutations).toEqual([]);
  await selectOrderAssignments(page, order);
  await order
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(order).not.toBeVisible();
  expect(api.orders[0]).toMatchObject({
    address: 'Москва',
    floor: 0,
    elevator: 'freight',
    customer: fixtureOrder.customer,
  });
  await edit.click();
  await order.getByLabel('Адрес', { exact: true }).fill('');
  await order.getByRole('spinbutton', { name: 'Этаж', exact: true }).fill('');
  await order.getByLabel('Очистить тип лифта', { exact: true }).click();
  await order
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(order).not.toBeVisible();
  expect(api.orders[0]).toMatchObject({
    address: null,
    floor: null,
    elevator: null,
  });
});
