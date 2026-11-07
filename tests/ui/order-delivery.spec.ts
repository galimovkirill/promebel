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

test('order delivery date range is required, saved and loaded in the table and editor', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await expect(
    page.getByRole('columnheader', { name: 'Дата доставки', exact: true }),
  ).toBeVisible();
  const headers = await page.getByRole('columnheader').allTextContents();
  expect(headers.indexOf('Дата доставки')).toBe(
    headers.indexOf('К оплате') + 1,
  );
  await expect(
    page.getByRole('cell', { name: '08.11.2026 — 15.11.2026', exact: true }),
  ).toBeVisible();
  const deliveryHeader = page.getByRole('columnheader', {
    name: 'Дата доставки',
    exact: true,
  });
  await deliveryHeader.evaluate((element) => {
    const scroller = element.closest('.ant-table-content')!;
    scroller.scrollLeft = (element as HTMLElement).offsetLeft - 40;
  });
  await page.locator('.table-card').screenshot({
    path: info.outputPath('orders-delivery-range-table.png'),
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await selectOrderAssignments(page, dialog);
  await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await dialog.getByLabel('Номер договора', { exact: true }).fill('ДАТЫ-1');
  for (const label of [
    'Стоимость изделия',
    'Стоимость доставки',
    'Стоимость сборки',
  ]) {
    await dialog.getByLabel(label, { exact: true }).fill('0');
  }
  await dialog.locator('.ant-picker-range .ant-picker-clear').click();
  await dialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    dialog.getByText('Укажите диапазон даты доставки.', { exact: true }),
  ).toBeVisible();
  expect(api.mutations).toEqual([]);
  await dialog.getByPlaceholder('От', { exact: true }).fill('29.02.2028');
  await dialog.getByPlaceholder('До', { exact: true }).fill('03.03.2028');
  await dialog.getByPlaceholder('До', { exact: true }).press('Enter');
  const formHelp = dialog.getByRole('button', {
    name: 'Подсказка о дате доставки',
    exact: true,
  });
  const hint = page.getByRole('tooltip').filter({
    hasText: 'Введите предполагаемую дату доставки',
  });
  await dialog.getByPlaceholder('От', { exact: true }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(formHelp).toBeFocused();
  await expect(hint).toHaveText('Введите предполагаемую дату доставки');
  const hintId = await hint.getAttribute('id');
  if (!hintId) throw new Error('У подсказки даты доставки отсутствует id.');
  await expect(formHelp).toHaveAttribute('aria-describedby', hintId);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(dialog).toBeVisible();
  expect(api.mutations).toEqual([]);
  await expect(dialog.getByPlaceholder('От', { exact: true })).toHaveValue(
    '29.02.2028',
  );
  await expect(dialog.getByPlaceholder('До', { exact: true })).toHaveValue(
    '03.03.2028',
  );
  await page.screenshot({
    path: info.outputPath('order-delivery-hint-keyboard.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await dialog.getByPlaceholder('От', { exact: true }).focus();
  await expect(hint).toBeHidden();
  await formHelp.hover();
  await expect(hint).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(hint).toBeHidden();
  const formHelpAlignment = await formHelp.evaluate((element) => {
    const control = element
      .closest('.ant-form-item')!
      .querySelector('.ant-form-item-control')!
      .getBoundingClientRect();
    const icon = element.getBoundingClientRect();
    return Math.abs(control.right - icon.right);
  });
  expect(formHelpAlignment).toBeLessThanOrEqual(2);
  await dialog.screenshot({
    path: info.outputPath('order-delivery-range.png'),
    animations: 'disabled',
  });
  await dialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations[0].body).toMatchObject({
    deliveryDateFrom: '2028-02-29',
    deliveryDateTo: '2028-03-03',
  });
  expect(api.mutations[0].body).not.toHaveProperty('deliveryDateRange');
  await expect(
    page.getByRole('cell', { name: '29.02.2028 — 03.03.2028', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Редактировать заказ ДАТЫ-1', exact: true })
    .click();
  const edit = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await edit.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(edit.getByPlaceholder('От', { exact: true })).toHaveValue(
    '29.02.2028',
  );
  await expect(edit.getByPlaceholder('До', { exact: true })).toHaveValue(
    '03.03.2028',
  );
});

test('delivery date filter includes overlapping boundaries, survives reload and resets', async ({
  page,
  api,
}, info) => {
  api.orders = [
    {
      ...structuredClone(fixtureOrder),
      number: 'ДОСТАВКА-А',
      contractNumber: 'ДОСТАВКА-А',
    },
    {
      ...structuredClone(fixtureOrder),
      id: 'delivery-b',
      number: 'ДОСТАВКА-Б',
      contractNumber: 'ДОСТАВКА-Б',
      deliveryDateFrom: '2026-11-15',
      deliveryDateTo: '2026-11-20',
    },
    {
      ...structuredClone(fixtureOrder),
      id: 'delivery-c',
      number: 'ДОСТАВКА-В',
      contractNumber: 'ДОСТАВКА-В',
      deliveryDateFrom: '2026-11-16',
      deliveryDateTo: '2026-11-25',
    },
    {
      ...structuredClone(fixtureOrder),
      id: 'delivery-d',
      number: 'ДОСТАВКА-Г',
      contractNumber: 'ДОСТАВКА-Г',
      deliveryDateFrom: '2026-11-01',
      deliveryDateTo: '2026-11-14',
    },
  ];
  await page.goto('/orders');
  const filters = page.getByRole('region', { name: 'Фильтры' });
  const dates = filters.getByLabel('Диапазон дат доставки');
  await dates.first().fill('15.11.2026');
  await dates.last().fill('15.11.2026');
  await dates.last().press('Enter');
  await filters.getByRole('button', { name: /Применить$/ }).click();
  await expect(page.getByText('Заказов: 2', { exact: true })).toBeVisible();
  await expect(filters.getByText('Выбрано: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'ДОСТАВКА-А/Р', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'ДОСТАВКА-Б/Р', exact: true }),
  ).toBeVisible();
  expect(api.orderQueries.at(-1)).toContain('deliveryDateFrom=2026-11-15');
  expect(api.orderQueries.at(-1)).toContain('deliveryDateTo=2026-11-15');
  await page.reload();
  await expect(dates.first()).toHaveValue('15.11.2026');
  await expect(dates.last()).toHaveValue('15.11.2026');
  await expect(page.getByText('Заказов: 2', { exact: true })).toBeVisible();
  await filters.getByLabel('Базовый номер договора').fill('ДОСТАВКА-А');
  await filters.getByRole('button', { name: /Применить$/ }).click();
  await expect(page.getByText('Заказов: 1', { exact: true })).toBeVisible();
  await expect(filters.getByText('Выбрано: 2', { exact: true })).toBeVisible();
  for (const name of [
    'Описание фильтра даты доставки',
    'Описание фильтра даты предстоящего платежа',
  ]) {
    const alignment = await filters.getByLabel(name).evaluate((element) => {
      const control = element
        .closest('.ant-form-item')!
        .querySelector('.ant-form-item-control')!
        .getBoundingClientRect();
      const icon = element.getBoundingClientRect();
      return Math.abs(control.right - icon.right);
    });
    expect(alignment).toBeLessThanOrEqual(2);
  }
  await filters.screenshot({
    path: info.outputPath('delivery-date-filter.png'),
    animations: 'disabled',
  });
  await filters.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(dates.first()).toHaveValue('');
  await expect(dates.last()).toHaveValue('');
  await expect(page.getByText('Заказов: 4', { exact: true })).toBeVisible();
  expect(api.orderQueries.at(-1)).not.toContain('deliveryDate');
});
