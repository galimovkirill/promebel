import { selectOrderAssignments, fillOrderDeliveryRange } from './order-form';
import { test, expect, fixtureCustomer, fixtureOrder } from './fixtures';
import type { Locator } from '@playwright/test';
import type { ContractPayment, Role } from '../../apps/frontend/src/api/types';
import { ROLE_LABELS } from '../../apps/frontend/src/api/types';

const selectOrderTab = (dialog: Locator) => fillOrderDeliveryRange(dialog);

const activePrepayment = (
  contractId: string,
  amount = '1000.00',
): ContractPayment => ({
  id: 'fixture-active-prepayment',
  contractId,
  amount,
  receivedAt: '2026-10-10T10:30:00.000Z',
  method: 'QR-код',
  purpose: 'Предоплата',
  installmentDueDate: null,
  recordedById: fixtureOrder.createdBy.id,
  recordedBy: fixtureOrder.createdBy,
  createdAt: '2026-10-10T10:30:00.000Z',
});

test('orders require showroom and customer selections on creation and editing', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const create = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await selectOrderTab(create);
  await create
    .getByRole('checkbox', { name: 'Добавить договор на изделие', exact: true })
    .uncheck();
  await create
    .getByLabel('Номер договора', { exact: true })
    .fill('ОБЯЗАТЕЛЬНЫЕ-1');
  await create.getByLabel('Стоимость доставки', { exact: true }).fill('0');
  await create.getByLabel('Стоимость сборки', { exact: true }).fill('0');
  await create.getByLabel('Стоимость подъёма', { exact: true }).fill('0');
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    create.getByRole('tab', { name: 'Клиент', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    create.getByText('Выберите салон', { exact: true }),
  ).toBeVisible();
  await expect(
    create
      .locator('#customerId_help')
      .getByText('Выберите покупателя', { exact: true }),
  ).toBeVisible();
  for (const label of ['Салон', 'Покупатель']) {
    await expect(
      create.getByRole('combobox', { name: label, exact: true }),
    ).toHaveAttribute('aria-required', 'true');
    await expect(
      create.getByRole('combobox', { name: label, exact: true }),
    ).toHaveAttribute('aria-invalid', 'true');
  }
  expect(api.mutations).toEqual([]);
  await create.screenshot({
    path: info.outputPath('required-order-selections.png'),
    animations: 'disabled',
  });
  await selectOrderAssignments(page, create);
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(create).not.toBeVisible();
  expect(api.mutations[0].body).toMatchObject({
    customerId: fixtureCustomer.id,
    showroomId: fixtureOrder.showroom.id,
  });
  await page
    .getByRole('button', {
      name: 'Редактировать заказ ОБЯЗАТЕЛЬНЫЕ-1',
      exact: true,
    })
    .click();
  const edit = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  for (const [clear, message] of [
    ['Очистить салон', 'Выберите салон'],
    ['Снять выбор покупателя', 'Выберите покупателя'],
  ]) {
    await edit.getByLabel(clear, { exact: true }).click();
    await edit
      .getByRole('button', { name: 'Сохранить изменения', exact: true })
      .click();
    await expect(
      edit
        .locator('.ant-form-item-explain-error')
        .getByText(message, { exact: true }),
    ).toBeVisible();
    expect(api.mutations).toHaveLength(1);
    await selectOrderAssignments(page, edit);
  }
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(edit).not.toBeVisible();
  expect(api.mutations).toHaveLength(2);
});

test('order product type is required, persists selections and supports legacy edits', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const create = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  // Check the untouched form before the shared helper supplies required selections.
  await create.getByRole('tab', { name: 'Заказ', exact: true }).click();
  const type = create.getByRole('combobox', {
    name: 'Тип изделия',
    exact: true,
  });
  await expect(type).toHaveAttribute('aria-required', 'true');
  await expect(
    create
      .locator('.ant-select-selection-item')
      .filter({ hasText: /^(Корпусная мебель|Кровать)$/ }),
  ).toHaveCount(0);
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await create.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(type).toHaveAttribute('aria-invalid', 'true');
  await expect(create.locator('#productType_help')).toHaveText(
    'Выберите тип изделия',
  );
  expect(api.mutations).toHaveLength(0);
  await create.screenshot({
    path: info.outputPath('product-type-required.png'),
    animations: 'disabled',
  });
  await selectOrderAssignments(page, create);
  await create.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await type.press('ArrowDown');
  for (const label of ['Корпусная мебель', 'Кровать']) {
    await expect(
      page
        .locator('.ant-select-dropdown:visible')
        .getByText(label, { exact: true }),
    ).toBeVisible();
  }
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Кровать', { exact: true })
    .click();
  await create
    .getByRole('checkbox', { name: 'Добавить договор на изделие', exact: true })
    .uncheck();
  await create.getByLabel('Номер договора', { exact: true }).fill('ТИП-1');
  await create.getByLabel('Стоимость доставки', { exact: true }).fill('0');
  await create.getByLabel('Стоимость сборки', { exact: true }).fill('0');
  await create.getByLabel('Стоимость подъёма', { exact: true }).fill('0');
  api.fail('POST', '/api/v1/orders', 'network');
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(create.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  await expect(
    create.locator('.ant-select-selection-item').filter({ hasText: 'Кровать' }),
  ).toBeVisible();
  api.recover('POST', '/api/v1/orders');
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(create).not.toBeVisible();
  expect(api.mutations[0].body).toMatchObject({ productType: 'bed' });
  await page
    .getByRole('button', { name: 'Редактировать заказ ТИП-1', exact: true })
    .click();
  const edit = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await edit.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await expect(
    edit.locator('.ant-select-selection-item').filter({ hasText: 'Кровать' }),
  ).toBeVisible();
  await edit
    .getByRole('combobox', { name: 'Тип изделия', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Корпусная мебель', { exact: true })
    .click();
  await edit.screenshot({
    path: info.outputPath('product-type-selected.png'),
    animations: 'disabled',
  });
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(edit).not.toBeVisible();
  expect(api.mutations[1].body).toMatchObject({
    productType: 'cabinetFurniture',
  });
  api.orders[0].productType = null;
  await page.reload();
  await page
    .getByRole('button', { name: 'Редактировать заказ ТИП-1', exact: true })
    .click();
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(edit.locator('#productType_help')).toHaveText(
    'Выберите тип изделия',
  );
  expect(api.mutations).toHaveLength(2);
  await edit
    .getByRole('combobox', { name: 'Тип изделия', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Кровать', { exact: true })
    .click();
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(edit).not.toBeVisible();
  expect(api.mutations[2].body).toMatchObject({ productType: 'bed' });
});

test('orders page marks installment order numbers and loads data once', async ({
  page,
  api,
}, testInfo) => {
  const furnitureContract = api.orders[0].contracts[0];
  api.orders[0].paidAmount = '1000.00';
  api.orders[0].balance = '130251.74';
  api.orders[0].liftingCost = '4000.00';
  api.orders[0].totalCost = '131251.74';
  furnitureContract.paidAmount = '1000.00';
  api.orders[0].customer!.email = 'anna@example.test';
  api.payments.set(furnitureContract.id, [
    {
      id: 'fixture-payment',
      contractId: furnitureContract.id,
      amount: '1000.00',
      receivedAt: '2026-10-09T10:30:00.000Z',
      method: 'QR-код',
      purpose: 'Предоплата',
      installmentDueDate: null,
      recordedById: fixtureOrder.createdBy.id,
      recordedBy: fixtureOrder.createdBy,
      createdAt: '2026-10-09T10:30:00.000Z',
    },
  ]);
  await page.goto('/orders');
  await expect(page.getByText('Заказов: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Дизайнер', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Номер договора', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'К оплате', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Телефон клиента', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Дата оформления', exact: true }),
  ).toHaveCount(0);
  expect(
    (await page.getByRole('columnheader').allTextContents()).slice(-3),
  ).toEqual(['Дизайнер', 'Телефон клиента', 'Действия']);
  await expect(
    page.getByRole('columnheader', { name: 'Салон', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Администратор А.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('+7 (999) 123-45-67', { exact: true }),
  ).toBeVisible();
  const tableRow = page.getByRole('row').filter({
    has: page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  });
  await expect(tableRow).toContainText('130 251,74 ₽');
  const detailsButton = page.getByRole('button', {
    name: `Показать подробности заказа ${fixtureOrder.number}`,
    exact: true,
  });
  await expect(detailsButton).toHaveAttribute('aria-expanded', 'false');
  await detailsButton.click();
  const details = page.getByLabel(
    `Подробная информация о заказе ${fixtureOrder.number}`,
  );
  const hideDetailsButton = page.getByRole('button', {
    name: `Скрыть подробности заказа ${fixtureOrder.number}`,
    exact: true,
  });
  await expect(hideDetailsButton).toHaveAttribute('aria-expanded', 'true');
  await expect(details).toBeVisible();
  const contractDetails = details.locator(':scope > section').first();
  await expect(
    contractDetails.getByRole('heading', { name: 'Договор', exact: true }),
  ).toBeVisible();
  expect(
    await contractDetails
      .locator('.ant-descriptions-item-label')
      .allTextContents(),
  ).toEqual([
    'Покупатель',
    'Электронная почта',
    'Дата',
    'Тип покупателя',
    'Салон',
    'Срок изготовления',
    'Тип изделия',
    'Комментарий',
  ]);
  await expect(contractDetails).toContainText('Иванова Анна Сергеевна');
  await expect(contractDetails).toContainText('anna@example.test');
  await expect(contractDetails).toContainText('09.10.2026');
  await expect(contractDetails).toContainText('Физ.лицо');
  await expect(contractDetails).toContainText('Салон на Ленинском (MSK-01)');
  await expect(contractDetails).toContainText('25 раб. дн.');
  const costDetails = details.locator(
    `[aria-labelledby="order-${fixtureOrder.id}-costs"]`,
  );
  await expect(costDetails.getByText('Стоимость и оплата')).toBeVisible();
  const costColumns = costDetails.locator('.order-cost-column');
  await expect(costColumns).toHaveCount(2);
  expect(
    await costColumns
      .nth(0)
      .locator('.ant-descriptions-item-label')
      .allTextContents(),
  ).toEqual([
    'Стоимость изделия',
    'Доставка',
    'Сборка',
    'Общая стоимость',
    'Подъём',
  ]);
  const totalCost = costColumns
    .nth(0)
    .locator('.ant-descriptions-row')
    .filter({ hasText: 'Общая стоимость' });
  await expect(totalCost).toContainText('131 251,74 ₽');
  await expect(totalCost).not.toContainText('135 251,74 ₽');
  await expect(
    costColumns
      .nth(0)
      .locator('.ant-descriptions-row')
      .filter({ hasText: 'Подъём' }),
  ).toContainText('4 000,00 ₽');
  expect(
    await costColumns
      .nth(1)
      .locator('.ant-descriptions-item-label')
      .allTextContents(),
  ).toEqual(['Оплачено', 'Предоплата по изделию', 'Остаток']);
  await expect(details.getByText('График платежей по рассрочке')).toBeVisible();
  const installmentSchedule = details.locator(':scope > section').last();
  await expect(installmentSchedule).toHaveClass(/order-installment-schedule/);
  await expect(installmentSchedule).toContainText(
    'График платежей по рассрочке',
  );
  await expect(
    details.getByRole('columnheader', { name: 'Дата платежа' }),
  ).toBeVisible();
  await expect(details.getByText('15 625,07 ₽').first()).toBeVisible();
  await expect(details.getByText('Договоры', { exact: true })).toHaveCount(0);
  await expect(
    details.getByText('История платежей', { exact: true }),
  ).toHaveCount(0);
  await page.getByRole('heading', { name: 'Заказы', exact: true }).hover();
  await expect(
    page.getByRole('tooltip', { name: 'Скрыть подробности', exact: true }),
  ).not.toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('orders-table-expanded.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await hideDetailsButton.click();
  await expect(details).not.toBeVisible();
  expect(api.identityReads).toBe(1);
  expect(api.orderReads).toBe(1);
  await page.screenshot({
    path: testInfo.outputPath('orders-table.png'),
    fullPage: true,
    animations: 'disabled',
  });
  if (testInfo.project.name === 'mobile') {
    for (const [label, filename] of [
      ['Стоимость', 'cost'],
      ['Оплачено', 'paid'],
      ['К оплате', 'due'],
    ]) {
      const header = page.getByRole('columnheader', {
        name: label,
        exact: true,
      });
      await header.evaluate((element) => {
        const scroller = element.closest('.ant-table-content')!;
        scroller.scrollLeft = (element as HTMLElement).offsetLeft;
      });
      await page.locator('.table-card').screenshot({
        path: testInfo.outputPath(`orders-table-${filename}.png`),
        animations: 'disabled',
      });
    }
  }
});

test('installment schedule highlights rows by status', async ({
  page,
  api,
}, testInfo) => {
  const schedule = api.orders[0].contracts[0].installmentPlan!.schedule;
  schedule[0].status = 'paid';
  schedule[1].status = 'overdue';
  schedule[2].status = 'due_today';
  schedule[3].status = 'partial';

  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Показать подробности заказа ${fixtureOrder.number}`,
    })
    .click();

  const rows = page.locator(
    '.installment-schedule-table tbody tr.installment-schedule-row',
  );
  await expect(rows.nth(0)).toHaveClass(/installment-schedule-row-paid/);
  await expect(rows.nth(1)).toHaveClass(/installment-schedule-row-overdue/);
  await expect(rows.nth(2)).toHaveClass(/installment-schedule-row-due_today/);
  await expect(rows.nth(3)).toHaveClass(/installment-schedule-row-partial/);
  await page.screenshot({
    path: testInfo.outputPath('installment-status-highlights.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('installment payment selects a schedule date and allows an early overpayment', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  const furnitureContract = api.orders[0].contracts[0];
  api.payments.set(furnitureContract.id, [
    activePrepayment(furnitureContract.id, '62500.25'),
  ]);
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await dialog.getByLabel('Сумма').fill('1000');
  await dialog.getByLabel('Способ оплаты').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'QR-код' })
    .click();
  await dialog.getByLabel('Назначение платежа').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Рассрочка' })
    .click();
  await expect(dialog.getByLabel('Платёж по графику')).toBeDisabled();
  await expect(dialog.getByLabel('Платёж по графику')).toHaveValue(
    'Платёж №1 — 9 ноября 2026 г.',
  );
  await expect(dialog).toContainText('Минимальная сумма платежа — 15 625,06 ₽');
  await expect(dialog).toContainText(
    'Сумма платежа должна быть не меньше 15 625,06 ₽.',
  );
  await dialog.getByLabel('Сумма').fill('20000');
  await dialog.getByLabel('Принял оплату').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Тестовый сотрудник — Администратор' })
    .click();
  await dialog.getByRole('button', { name: 'Записать платёж' }).click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)).toMatchObject({
    body: {
      amount: '20000',
      purpose: 'Рассрочка',
      installmentScheduleItemId: '20000000-0000-4000-8000-000000000001',
    },
  });
});

test('additional and installment purposes require the full prepayment', async ({
  page,
}) => {
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await expect(dialog).toContainText(
    'Сначала полностью внесите обязательную предоплату.',
  );
  await dialog.getByLabel('Назначение платежа').click();
  const options = page.locator(
    '.ant-select-dropdown:visible .ant-select-item-option',
  );
  await expect(options.filter({ hasText: /^Предоплата$/ })).not.toHaveClass(
    /ant-select-item-option-disabled/,
  );
  await expect(options.filter({ hasText: /^Доплата$/ })).toHaveCount(0);
  await expect(options.filter({ hasText: /^Рассрочка$/ })).toHaveClass(
    /ant-select-item-option-disabled/,
  );
});

test('prepayment purpose fills its remainder and becomes disabled when fully paid', async ({
  page,
  api,
}, testInfo) => {
  const furnitureContract = api.orders[0].contracts[0];
  api.payments.set(furnitureContract.id, [
    activePrepayment(furnitureContract.id),
  ]);
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  let dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await dialog.getByLabel('Назначение платежа').click();
  let options = page.locator(
    '.ant-select-dropdown:visible .ant-select-item-option',
  );
  await expect(options.filter({ hasText: /^Предоплата$/ })).not.toHaveClass(
    /ant-select-item-option-disabled/,
  );
  await expect(options.filter({ hasText: /^Доплата$/ })).toHaveCount(0);
  await expect(options.filter({ hasText: /^Рассрочка$/ })).toHaveClass(
    /ant-select-item-option-disabled/,
  );
  await options.filter({ hasText: /^Предоплата$/ }).click();
  await expect(dialog.getByLabel('Сумма')).toHaveValue('61.500,25');
  await expect(dialog).toContainText('Остаток по предоплате — 61 500,25 ₽');
  await dialog.getByRole('button', { name: 'Закрыть' }).click();

  api.payments.set(furnitureContract.id, [
    activePrepayment(furnitureContract.id, '62500.25'),
  ]);
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await dialog.getByLabel('Назначение платежа').scrollIntoViewIfNeeded();
  await dialog.getByLabel('Назначение платежа').click();
  options = page.locator(
    '.ant-select-dropdown:visible .ant-select-item-option',
  );
  await expect(options.filter({ hasText: /^Предоплата$/ })).toHaveClass(
    /ant-select-item-option-disabled/,
  );
  await expect(options.filter({ hasText: /^Доплата$/ })).toHaveCount(0);
  await expect(options.filter({ hasText: /^Рассрочка$/ })).not.toHaveClass(
    /ant-select-item-option-disabled/,
  );
  await page.screenshot({
    path: testInfo.outputPath('installment-payment-purposes.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .locator('.ant-select-dropdown:visible .rc-virtual-list-holder-inner')
    .screenshot({
      path: testInfo.outputPath('installment-payment-purpose-options.png'),
      animations: 'disabled',
    });
});

test('orders can be filtered by number, customer name, showroom, creator, installment and date range', async ({
  page,
  api,
}, testInfo) => {
  const secondOrder = structuredClone(fixtureOrder);
  secondOrder.id = 'second-order';
  secondOrder.number = 'СПБ4102';
  secondOrder.contractNumber = 'СПБ4102';
  secondOrder.hasInstallment = false;
  secondOrder.orderDate = '2026-09-20';
  secondOrder.showroom = {
    ...fixtureOrder.showroom!,
    id: '10000000-0000-4000-8000-000000000002',
    code: 'SPB-02',
    name: 'Салон на Невском',
  };
  secondOrder.createdBy = {
    id: '2',
    name: 'Дизайнер Анна Смирнова',
    role: 'designer',
  };
  secondOrder.customer = {
    ...fixtureCustomer,
    id: '20000000-0000-4000-8000-000000000002',
    type: 'legalEntity',
    firstName: null,
    lastName: null,
    middleName: null,
    phoneNumber: null,
    legalName: 'ООО «Вектор»',
    inn: '7801234567',
  };
  api.orders = [structuredClone(fixtureOrder), secondOrder];
  const paidInstallment =
    api.orders[0].contracts[0].installmentPlan!.schedule[0];
  paidInstallment.paidAmount = paidInstallment.amount;
  paidInstallment.balance = '0.00';
  paidInstallment.status = 'paid';

  await page.goto('/orders');
  const filters = page.getByRole('region', { name: 'Фильтры' });
  await expect(filters.getByLabel('Базовый номер договора')).toBeVisible();
  await expect(filters.getByLabel('Покупатель')).toBeVisible();
  await expect(filters.getByLabel('Салон')).toBeVisible();
  await expect(filters.getByLabel('Создатель')).toBeVisible();
  await expect(filters.getByLabel('Рассрочка')).toBeVisible();
  await expect(
    filters.getByText('Дата оформления', { exact: true }),
  ).toBeVisible();
  await expect(filters.locator('#installmentPaymentDate')).toBeVisible();
  await filters
    .getByLabel('Описание фильтра даты предстоящего платежа')
    .hover();
  const paymentDateTooltip = page.getByRole('tooltip');
  await expect(
    paymentDateTooltip.getByText(
      'Отображает в таблице заказы, у которых есть неоплаченные платежи в эти даты.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(paymentDateTooltip.locator('strong')).toHaveText(
    'Только для заказов в рассрочку.',
  );
  const paymentDateTooltipPopup = page.locator('.ant-tooltip:visible');
  await expect(paymentDateTooltipPopup).toBeVisible();
  await expect
    .poll(async () => (await paymentDateTooltipPopup.boundingBox())?.width ?? 0)
    .toBeGreaterThan(300);
  await paymentDateTooltipPopup.screenshot({
    path: testInfo.outputPath('orders-payment-date-tooltip.png'),
    animations: 'disabled',
  });
  await page.mouse.move(0, 0);
  await expect(paymentDateTooltip).toBeHidden();
  const paymentDateHelp = filters.getByLabel(
    'Описание фильтра даты предстоящего платежа',
  );
  await filters.getByLabel('Диапазон дат предстоящего платежа').first().focus();
  await page.keyboard.press('Shift+Tab');
  await expect(paymentDateHelp).toBeFocused();
  await expect(paymentDateTooltip).toBeVisible();
  const paymentDateTooltipId = await paymentDateTooltip.getAttribute('id');
  if (!paymentDateTooltipId) throw new Error('У подсказки отсутствует id.');
  await expect(paymentDateHelp).toHaveAttribute(
    'aria-describedby',
    paymentDateTooltipId,
  );
  await page.screenshot({
    path: testInfo.outputPath('orders-payment-date-tooltip-focus.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await filters.getByLabel('Базовый номер договора').focus();
  await expect(paymentDateTooltip).toBeHidden();

  await filters.getByLabel('Базовый номер договора').fill('2801');
  await filters.getByLabel('Покупатель').click();
  await filters.getByLabel('Покупатель').fill('Вектор');
  await expect(
    page
      .locator('.ant-select-dropdown:visible .ant-select-item-option')
      .filter({ hasText: 'ООО «Вектор»' }),
  ).toBeVisible();
  await filters.getByLabel('Покупатель').fill('Иванова');
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Иванова Анна Сергеевна' })
    .click();
  await filters.getByLabel('Салон').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Салон на Ленинском (MSK-01)' })
    .click();
  await filters.getByLabel('Создатель').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: fixtureOrder.createdBy.name })
    .click();
  const orderDateInputs = filters.getByLabel('Диапазон дат оформления');
  await orderDateInputs.first().fill('01.10.2026');
  await orderDateInputs.last().fill('10.10.2026');
  await orderDateInputs.last().press('Enter');
  await filters.getByRole('button', { name: 'Применить' }).click();

  await expect(page.getByText('Заказов: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText(secondOrder.number, { exact: true })).toHaveCount(
    0,
  );
  expect(api.orderQueries.at(-1)).toContain('number=2801');
  expect(api.orderQueries.at(-1)).toContain(
    `customerId=${encodeURIComponent(fixtureCustomer.id)}`,
  );
  expect(api.orderQueries.at(-1)).toContain(
    `showroomId=${encodeURIComponent(fixtureOrder.showroom!.id)}`,
  );
  expect(api.orderQueries.at(-1)).toContain('createdById=1');
  expect(api.orderQueries.at(-1)).toContain('orderDateFrom=2026-10-01');
  expect(api.orderQueries.at(-1)).toContain('orderDateTo=2026-10-10');
  await page.screenshot({
    path: testInfo.outputPath('orders-filters.png'),
    fullPage: true,
    animations: 'disabled',
  });

  await filters.getByRole('button', { name: 'Сбросить' }).click();
  await expect(page.getByText('Заказов: 2', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: secondOrder.number, exact: true }),
  ).toBeVisible();

  const paymentDateInputs = filters.getByLabel(
    'Диапазон дат предстоящего платежа',
  );
  await paymentDateInputs.first().fill('01.11.2026');
  await paymentDateInputs.last().fill('10.11.2026');
  await paymentDateInputs.last().press('Enter');
  await filters.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText('Заказов: 0', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(page.getByText(secondOrder.number, { exact: true })).toHaveCount(
    0,
  );
  expect(api.orderQueries.at(-1)).toContain(
    'installmentPaymentDateFrom=2026-11-01',
  );
  expect(api.orderQueries.at(-1)).toContain(
    'installmentPaymentDateTo=2026-11-10',
  );

  await paymentDateInputs.first().fill('01.12.2026');
  await paymentDateInputs.last().fill('10.12.2026');
  await paymentDateInputs.last().press('Enter');
  await filters.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText('Заказов: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toBeVisible();

  await filters.getByRole('button', { name: 'Сбросить' }).click();
  await expect(page.getByText('Заказов: 2', { exact: true })).toBeVisible();

  await filters.getByLabel('Рассрочка').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Без рассрочки' })
    .click();
  await filters.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText('Заказов: 1', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('cell', { name: secondOrder.number, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toHaveCount(0);
  expect(api.orderQueries.at(-1)).toContain('hasInstallment=false');
});

test('order totals expose contract breakdown and record contract payments', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.users = [
    {
      id: '2',
      name: 'Дизайнер Анна Смирнова',
      firstName: 'Анна',
      lastName: 'Дизайнер',
      middleName: 'Смирнова',
      email: 'designer@example.test',
      role: 'designer',
      createdAt: '2026-10-09T00:00:00.000Z',
    },
  ];
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Показать подробности заказа ${fixtureOrder.number}`,
      exact: true,
    })
    .click();
  const ordersTable = page.locator('.table-card > .ant-table-wrapper');
  await expect(
    ordersTable.getByRole('columnheader', { name: 'Стоимость' }),
  ).toBeVisible();
  await expect(
    ordersTable.getByRole('columnheader', { name: 'Оплачено' }).first(),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /0,00/ })).toHaveCount(0);
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText(`Изделие — ${fixtureOrder.contracts[0].number}`),
  ).toBeVisible();
  const summary = dialog.getByLabel('Сводка по оплате договора');
  await expect(
    summary.getByText('Сумма договора', { exact: true }),
  ).toBeVisible();
  await expect(summary.getByText('Оплачено', { exact: true })).toBeVisible();
  await expect(summary.getByText('Остаток', { exact: true })).toBeVisible();
  await expect(summary).toContainText('125 000,50 ₽');
  await expect(summary).toContainText('0,00 ₽');
  await expect(
    dialog.getByLabel('Дата и время платежа', { exact: true }),
  ).toHaveAttribute('placeholder', 'Выберите дату и время');
  await page.screenshot({
    path: info.outputPath('payment-summary.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await dialog.getByLabel('Сумма').fill('1000');
  await dialog.getByLabel('Способ оплаты').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'QR-код' })
    .click();
  await dialog.getByLabel('Назначение платежа').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Предоплата' })
    .click();
  await dialog.getByLabel('Принял оплату').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Дизайнер Анна Смирнова — Дизайнер' })
    .click();
  await dialog.getByRole('heading', { name: 'Записать платёж' }).click();
  await page.screenshot({
    path: info.outputPath('payment-create.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await dialog.getByRole('button', { name: 'Записать платёж' }).click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)).toMatchObject({
    method: 'POST',
    path: `/api/v1/contracts/${fixtureOrder.contracts[0].id}/payments`,
    body: {
      amount: fixtureOrder.contracts[0].requiredPrepayment,
      method: 'QR-код',
      purpose: 'Предоплата',
      recordedById: '2',
    },
  });
});

test('services payments hide purpose and use the generic purpose', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await dialog.locator('.ant-select[aria-label="Договор"]').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: /^Услуги — НШ2801\/У$/ })
    .click();
  await expect(dialog.getByLabel('Назначение платежа')).toHaveCount(0);
  await dialog.getByLabel('Сумма').fill('1000');
  await dialog.getByLabel('Способ оплаты').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: /^QR-код$/ })
    .click();
  await dialog.getByLabel('Принял оплату').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: /^Тестовый сотрудник — Администратор$/ })
    .click();
  await page.screenshot({
    path: info.outputPath('services-payment-create.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await dialog.getByRole('button', { name: 'Записать платёж' }).click();
  await expect(dialog).not.toBeVisible();
  const servicesContract = fixtureOrder.contracts.find(
    (contract) => contract.kind === 'services',
  )!;
  expect(api.mutations.at(-1)?.body).not.toHaveProperty('purpose');
  expect(api.payments.get(servicesContract.id)?.at(-1)?.purpose).toBe('Оплата');
});

test('designer records payments for themself', async ({ page, api }) => {
  api.role = 'designer';
  api.allowMutations = true;
  const furnitureContract = api.orders[0].contracts[0];
  api.payments.set(furnitureContract.id, [
    activePrepayment(furnitureContract.id, '62500.25'),
  ]);
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Платежи по заказу ${fixtureOrder.number}`,
  });
  await expect(dialog.getByLabel('Принял оплату')).toBeDisabled();
  await expect(
    dialog.getByText('Тестовый сотрудник — Дизайнер', { exact: true }),
  ).toBeVisible();
  await dialog.getByLabel('Сумма').fill('500');
  await dialog.getByRole('button', { name: 'Записать платёж' }).click();
  await expect(dialog.getByText('Выберите способ оплаты.')).toBeVisible();
  await expect(dialog.getByText('Выберите назначение платежа.')).toBeVisible();
  expect(api.mutations).toHaveLength(0);
  await dialog.getByLabel('Способ оплаты').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: /^Наличные$/ })
    .click();
  await dialog.getByLabel('Назначение платежа').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: /^Рассрочка$/ })
    .click();
  await dialog.getByLabel('Сумма').fill('20000');
  await dialog.getByRole('button', { name: 'Записать платёж' }).click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)?.body).toMatchObject({
    amount: '20000',
    method: 'Наличные',
    purpose: 'Рассрочка',
    installmentScheduleItemId: '20000000-0000-4000-8000-000000000001',
    recordedById: '1',
  });
});

test('order editing adds a mattress contract without installment controls', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${fixtureOrder.contractNumber}`,
    })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Редактировать заказ' });
  await dialog.getByRole('tab', { name: 'Матрасы' }).click();
  await dialog
    .getByRole('button', { name: 'Добавить договор на матрас' })
    .click();
  for (const [label, value] of [
    ['Серия', 'Optimal'],
    ['Модель', 'Clipper'],
    ['Ширина (мм)', '800'],
    ['Длина (мм)', '1900'],
    ['Чехол', 'Трикотаж'],
  ]) {
    await dialog.getByRole('combobox', { name: label, exact: true }).click();
    await page
      .locator('.ant-select-dropdown:visible .ant-select-item-option-content')
      .filter({ hasText: new RegExp(`^${value}$`) })
      .click();
    await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
  }
  await expect(dialog.getByLabel('Цена за единицу')).toHaveValue('18.430');
  await expect(dialog.getByLabel('Цена за единицу')).toHaveAttribute(
    'readonly',
    '',
  );
  await dialog.getByLabel('Количество').fill('2');
  await dialog.getByLabel('Предоплата за матрас').fill('20000');
  await expect(
    dialog.getByRole('checkbox', { name: 'Рассрочка' }),
  ).not.toBeVisible();
  await dialog.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations.at(-1)?.body).toMatchObject({
    mattresses: [
      {
        catalogueVariantId: '60000000-0000-4000-8004-000000000002',
        series: 'Optimal',
        cover: 'Трикотаж',
        widthMm: 800,
        lengthMm: 1900,
        quantity: 2,
        unitPrice: '18430.00',
        requiredPrepayment: '20000',
      },
    ],
  });
});

test('legal-entity orders disable mattresses and installments and use a prepayment select', async ({
  page,
  api,
}, testInfo) => {
  api.role = 'designer';
  api.customers = [
    {
      ...fixtureCustomer,
      id: 'legal-customer',
      type: 'legalEntity',
      firstName: null,
      lastName: null,
      middleName: null,
      phoneNumber: null,
      email: null,
      passportNumber: null,
      passportIssuedBy: null,
      legalName: 'ООО «Тест»',
      inn: '7801234567',
      kpp: '780101001',
      ogrn: '1234567890123',
      bik: '044030653',
      settlementAccount: '40702810100000000001',
      bankName: 'Тестовый банк',
      directorName: 'Иванов Иван Иванович',
      canChangeType: true,
    },
  ];
  await page.goto('/orders');
  await page.getByRole('button', { name: 'Создать заказ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Создать заказ' });
  const selector = dialog.getByRole('combobox', { name: 'Покупатель' });
  await selector.fill('ООО');
  await page
    .locator('.ant-select-dropdown')
    .getByText('ООО «Тест» · ИНН 7801234567', { exact: true })
    .click();
  await dialog.getByRole('tab', { name: 'Заказ', exact: true }).click();
  await dialog.getByLabel('Номер договора').fill('ЮР-1');
  await dialog.getByLabel('Стоимость изделия').fill('100000');
  await expect(dialog.getByText('Номер договора: ЮР-1/ЮР')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Рассрочка' })).toHaveCount(
    0,
  );
  await expect(dialog.getByText('50%', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('tab', { name: 'Матрасы' })).toBeDisabled();
  await expect(
    dialog.getByText('Для юридических лиц рассрочка недоступна.'),
  ).toBeVisible();
  await dialog.screenshot({
    path: testInfo.outputPath('legal-order-form.png'),
    animations: 'disabled',
  });
});

test('admin generates and downloads a standard furniture contract from the download list', async ({
  page,
  api,
}, testInfo) => {
  api.allowMutations = true;
  api.orders[0] = {
    ...api.orders[0],
    contractNumber: api.orders[0].number,
    hasInstallment: false,
    installmentPeriod: null,
    installmentSum: null,
    installmentMonthlyPayment: null,
    contracts: api.orders[0].contracts.map((contract) =>
      contract.kind === 'furniture'
        ? {
            ...contract,
            number: api.orders[0].number,
            paymentScheme: 'regular',
            installmentPlan: null,
          }
        : contract,
    ),
  };
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  const contractsDialog = page.getByRole('dialog', {
    name: `Договоры заказа ${api.orders[0].number}`,
  });
  await expect(contractsDialog).toContainText(api.orders[0].number);
  await expect(
    page.getByRole('dialog', { name: 'Сформировать договор?' }),
  ).toHaveCount(0);
  const download = page.waitForEvent('download');
  await contractsDialog
    .getByRole('button', {
      name: `Сформировать договор ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  await page
    .getByRole('button', { name: 'Создать и скачать PDF', exact: true })
    .click();
  await download;
  await expect(
    page.getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    }),
  ).toBeVisible();
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', {
      name: api.orders[0].number,
      exact: true,
    }),
  });
  const actionsCell = row.locator('td').last();
  await expect(actionsCell.getByRole('button')).toHaveCount(5);
  const actionBounds = await actionsCell.evaluate((element) => {
    const cell = element.getBoundingClientRect();
    const buttons = Array.from(element.querySelectorAll('button')).map(
      (button) => button.getBoundingClientRect(),
    );
    return {
      cellLeft: cell.left,
      cellRight: cell.right,
      firstButtonLeft: buttons[0]?.left,
      lastButtonRight: buttons.at(-1)?.right,
    };
  });
  expect(actionBounds.firstButtonLeft).toBeGreaterThanOrEqual(
    actionBounds.cellLeft,
  );
  expect(actionBounds.lastButtonRight).toBeLessThanOrEqual(
    actionBounds.cellRight,
  );
  await page.screenshot({
    path: testInfo.outputPath('contract-download-action.png'),
    fullPage: true,
  });
  expect(api.mutations.at(-1)).toMatchObject({
    method: 'POST',
    path: `/api/v1/contracts/${api.orders[0].contracts[0].id}/documents`,
  });
});

test('employee uploads, renames and downloads an order attachment', async ({
  page,
  api,
}, testInfo) => {
  api.role = 'designer';
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть файлы заказа ${api.orders[0].number}`,
    })
    .click();
  const filesDialog = page.getByRole('dialog', {
    name: `Файлы заказа ${api.orders[0].number}`,
  });
  await expect(
    filesDialog.getByText('Файлы пока не прикреплены'),
  ).toBeVisible();
  await filesDialog.locator('input[type="file"]').setInputFiles({
    name: 'layout.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('fixture attachment'),
  });
  await expect(filesDialog.getByLabel('Название файла')).toHaveValue('layout');
  await filesDialog
    .getByLabel('Название файла')
    .fill('Утверждённый дизайн кухни');
  await filesDialog.getByRole('button', { name: 'Прикрепить файл' }).click();
  await expect(
    filesDialog.getByText('Утверждённый дизайн кухни', { exact: true }),
  ).toBeVisible();

  await filesDialog
    .getByRole('button', {
      name: 'Переименовать файл Утверждённый дизайн кухни',
    })
    .click();
  const renameDialog = page.getByRole('dialog', {
    name: 'Переименовать файл',
  });
  await expect(renameDialog.getByLabel('Новое название файла')).toHaveAttribute(
    'placeholder',
    'Введите новое название',
  );
  await renameDialog.getByLabel('Новое название файла').fill('Финальный макет');
  await renameDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(
    filesDialog.getByText('Финальный макет', { exact: true }),
  ).toBeVisible();

  const download = page.waitForEvent('download');
  await filesDialog
    .getByRole('button', { name: 'Скачать файл Финальный макет' })
    .click();
  await download;
  await filesDialog.screenshot({
    path: testInfo.outputPath('order-attachments.png'),
    animations: 'disabled',
  });
  expect(api.mutations).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        method: 'POST',
        path: `/api/v1/orders/${api.orders[0].id}/attachments`,
        body: { displayName: 'Утверждённый дизайн кухни' },
      }),
      expect.objectContaining({
        method: 'PATCH',
        path: `/api/v1/orders/${api.orders[0].id}/attachments/attachment-1`,
        body: { displayName: 'Финальный макет' },
      }),
    ]),
  );
});

test('admin can generate every supported unissued contract from the download list', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.orders[0] = {
    ...api.orders[0],
    contracts: [
      ...api.orders[0].contracts,
      {
        id: 'fixture-mattress-contract',
        kind: 'mattress',
        number: `${api.orders[0].number}/М1`,
        totalAmount: '60000.00',
        requiredPrepayment: '20000.00',
        paymentScheme: 'regular',
        issuedAt: null,
        mandatoryIssuedAt: null,
        latestDocument: null,
        latestMandatoryDocument: null,
        paidAmount: '0.00',
        mattressDetails: {
          catalogueVariantId: null,
          modelName: null,
          modelDescription: null,
          series: 'Privilege Mustang',
          widthMm: 1800,
          lengthMm: 2000,
          cover: 'Jersey',
          quantity: 1,
          unitPrice: '60000.00',
        },
        installmentPlan: null,
      },
    ],
  };

  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Договоры заказа ${api.orders[0].number}`,
  });
  await expect(
    dialog.getByText('Договор на изделие в рассрочку', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Договор на услуги', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Договор на матрас', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Обязательно к любому договору', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: /^Сформировать / }),
  ).toHaveCount(4);
  await expect(
    dialog.getByRole('button', { name: /Сформировать договор/ }),
  ).toHaveCount(3);

  for (const contract of api.orders[0].contracts) {
    const download = page.waitForEvent('download');
    await dialog
      .getByRole('button', {
        name: `Сформировать договор ${contract.number}`,
        exact: true,
      })
      .click();
    await page
      .getByRole('button', { name: 'Создать и скачать PDF', exact: true })
      .click();
    await download;
  }

  const mandatoryGeneration = page.waitForRequest(
    (candidate) =>
      candidate.method() === 'POST' &&
      new URL(candidate.url()).pathname ===
        `/api/v1/contracts/${api.orders[0].contracts[0].id}/documents/mandatory`,
  );
  const mandatoryRequest = page.waitForRequest(
    (candidate) =>
      candidate.method() === 'GET' &&
      new URL(candidate.url()).pathname ===
        `/api/v1/contracts/${api.orders[0].contracts[0].id}/documents/mandatory/latest`,
  );
  const mandatoryDownload = page.waitForEvent('download');
  await dialog
    .getByRole('button', {
      name: `Сформировать обязательный договор к договору ${api.orders[0].contracts[0].number}`,
    })
    .click();
  await page
    .getByRole('button', { name: 'Создать и скачать PDF', exact: true })
    .click();
  await mandatoryGeneration;
  await mandatoryRequest;
  await mandatoryDownload;

  expect(api.mutations.slice(-4)).toEqual([
    ...api.orders[0].contracts.map((contract) => ({
      method: 'POST',
      path: `/api/v1/contracts/${contract.id}/documents`,
      body: { expectedOrderVersion: api.orders[0].version },
    })),
    {
      method: 'POST',
      path: `/api/v1/contracts/${api.orders[0].contracts[0].id}/documents/mandatory`,
      body: { expectedOrderVersion: api.orders[0].version },
    },
  ]);
});

test('service-only order downloads the mandatory contract separately', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.orders[0] = {
    ...api.orders[0],
    hasFurniture: false,
    contracts: api.orders[0].contracts.filter(
      (contract) => contract.kind === 'services',
    ),
  };

  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Договоры заказа ${api.orders[0].number}`,
  });
  const serviceContract = api.orders[0].contracts[0];
  await expect(
    dialog.getByText('Договор на услуги', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Обязательно к любому договору', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText(`К договору ${serviceContract.number}`, { exact: true }),
  ).toBeVisible();

  const generation = page.waitForRequest(
    (candidate) =>
      candidate.method() === 'POST' &&
      new URL(candidate.url()).pathname ===
        `/api/v1/contracts/${serviceContract.id}/documents/mandatory`,
  );
  const request = page.waitForRequest(
    (candidate) =>
      candidate.method() === 'GET' &&
      new URL(candidate.url()).pathname ===
        `/api/v1/contracts/${serviceContract.id}/documents/mandatory/latest`,
  );
  const download = page.waitForEvent('download');
  await dialog
    .getByRole('button', {
      name: `Сформировать обязательный договор к договору ${serviceContract.number}`,
    })
    .click();
  await page
    .getByRole('button', { name: 'Создать и скачать PDF', exact: true })
    .click();
  await generation;
  await request;
  await download;
});

test('admin regenerates an edited furniture contract from the download list', async ({
  page,
  api,
}, testInfo) => {
  api.allowMutations = true;
  api.orders[0] = {
    ...api.orders[0],
    contractNumber: api.orders[0].number,
    hasInstallment: false,
    installmentPeriod: null,
    installmentSum: null,
    installmentMonthlyPayment: null,
    contracts: api.orders[0].contracts.map((contract) =>
      contract.kind === 'furniture'
        ? {
            ...contract,
            number: api.orders[0].number,
            paymentScheme: 'regular',
            installmentPlan: null,
            issuedAt: null,
            latestDocument: {
              id: 'previous-document',
              revision: 1,
              templateVersion: 'furniture-docx-v1-fixture',
              generatedAt: '2026-10-12T12:00:00.000Z',
            },
          }
        : contract,
    ),
  };
  const furniture = api.orders[0].contracts.find(
    (contract) => contract.kind === 'furniture',
  )!;
  await page.route(
    `**/api/v1/contracts/${furniture.id}/documents/check`,
    (route) =>
      route.fulfill({
        json: {
          orderVersion: api.orders[0].version,
          contractNumber: furniture.number,
          customerName: 'Иванова Анна Сергеевна',
          totalAmount: furniture.totalAmount,
          prepayment: furniture.requiredPrepayment,
          warnings: [
            {
              key: 'seller_phone',
              label: 'Телефоны продавца',
              source: 'shared',
            },
            {
              key: 'seller_bank_name',
              label: 'Банк продавца',
              source: 'template',
            },
          ],
        },
      }),
  );
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  const contractsDialog = page.getByRole('dialog', {
    name: `Договоры заказа ${api.orders[0].number}`,
  });
  await expect(
    contractsDialog.getByText('Данные изменились после формирования PDF'),
  ).toBeVisible();
  await contractsDialog.getByText('Версия шаблона', { exact: true }).click();
  await expect(
    contractsDialog.getByText('furniture-docx-v1-fixture', { exact: true }),
  ).toBeVisible();
  const modalBody = contractsDialog.locator('.ant-modal-body');
  expect(
    await modalBody.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  const viewport = page.viewportSize()!;
  const bounds = (await contractsDialog.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  await contractsDialog.screenshot({
    path: testInfo.outputPath('contract-download-stale.png'),
    animations: 'disabled',
  });
  const existingPdf = page.waitForEvent('download');
  await contractsDialog
    .getByRole('button', {
      name: `Скачать сохранённый: договор ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  await existingPdf;
  expect(api.mutations).toHaveLength(0);
  await expect(
    page.getByRole('dialog', {
      name: 'Сформировать новую версию договора?',
    }),
  ).toHaveCount(0);
  const download = page.waitForEvent('download');
  await contractsDialog
    .getByRole('button', {
      name: `Создать новую редакцию: договор ${api.orders[0].number}`,
      exact: true,
    })
    .click();
  const review = page.getByRole('dialog', {
    name: 'Скачать новую версию договора?',
    exact: true,
  });
  const confirm = review.getByRole('button', {
    name: 'Создать и скачать PDF',
    exact: true,
  });
  await expect(review.getByRole('alert')).toContainText(
    'Заполните данные ниже или скачайте PDF с пропусками.',
  );
  await expect(
    review.getByText('Телефоны продавца', { exact: true }),
  ).toBeVisible();
  await expect(
    review.getByText('Банк продавца', { exact: true }),
  ).toBeVisible();
  await expect(
    review.getByRole('link', {
      name: 'Открыть настройки договоров',
      exact: true,
    }),
  ).toHaveCount(1);
  await expect(confirm).toBeEnabled();
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await expect(
    review.getByRole('button', { name: 'Вернуться к документам', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  expect(
    await review.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await review.screenshot({
    path: testInfo.outputPath('document-revision-review.png'),
    animations: 'disabled',
  });
  await confirm.click();
  await download;
  await expect(
    page.getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    }),
  ).toBeVisible();
});

test('download action lists every generated contract separately', async ({
  page,
  api,
}, testInfo) => {
  api.orders[0] = {
    ...api.orders[0],
    customer: {
      ...fixtureCustomer,
      type: 'legalEntity',
      firstName: null,
      lastName: null,
      middleName: null,
      phoneNumber: null,
      legalName: 'ООО «Тест»',
      inn: '7801234567',
      kpp: '780101001',
      ogrn: '1234567890123',
      bik: '044030653',
      settlementAccount: '40702810100000000001',
      bankName: 'Тестовый банк',
      directorName: 'Иванов Иван Иванович',
    },
    contracts: api.orders[0].contracts.map((contract, index) => ({
      ...contract,
      number:
        contract.kind === 'furniture'
          ? `${api.orders[0].number}/ЮР`
          : `${api.orders[0].number}/ЮР/У`,
      paymentScheme: 'regular',
      issuedAt: '2026-10-13T12:00:00.000Z',
      mandatoryIssuedAt:
        contract.kind === 'furniture' ? '2026-10-13T12:30:00.000Z' : null,
      latestDocument: {
        id: `legal-document-${index + 1}`,
        revision: 1,
        templateVersion: 'legal-docx-v1-fixture',
        generatedAt: '2026-10-13T12:00:00.000Z',
      },
      latestMandatoryDocument:
        contract.kind === 'furniture'
          ? {
              id: 'legal-mandatory-document',
              revision: 1,
              templateVersion: 'mandatory-contract-docx-v1-fixture',
              generatedAt: '2026-10-13T12:30:00.000Z',
            }
          : null,
    })),
  };
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Договоры заказа ${api.orders[0].number}`,
  });
  await expect(
    dialog.getByText('Договор на изделие для юр.лица', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Договор на услуги для юр.лица', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('Обязательно к любому договору', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: /Скачать договор/ }),
  ).toHaveCount(2);
  await dialog.screenshot({
    path: testInfo.outputPath('contract-download-list.png'),
    animations: 'disabled',
  });

  for (const contract of api.orders[0].contracts) {
    const request = page.waitForRequest(
      (candidate) =>
        new URL(candidate.url()).pathname ===
        `/api/v1/contracts/${contract.id}/documents/latest`,
    );
    const download = page.waitForEvent('download');
    await dialog
      .getByRole('button', {
        name: `Скачать договор ${contract.number}`,
        exact: true,
      })
      .click();
    await request;
    await download;
  }

  const furnitureContract = api.orders[0].contracts.find(
    (contract) => contract.kind === 'furniture',
  )!;
  const mandatoryRequest = page.waitForRequest(
    (candidate) =>
      new URL(candidate.url()).pathname ===
      `/api/v1/contracts/${furnitureContract.id}/documents/mandatory/latest`,
  );
  const mandatoryDownload = page.waitForEvent('download');
  await dialog
    .getByRole('button', {
      name: `Скачать обязательный договор к договору ${furnitureContract.number}`,
    })
    .click();
  await mandatoryRequest;
  await mandatoryDownload;
});

test('auto-calculated prepayment does not retain a stale minimum error', async ({
  page,
  api,
}) => {
  api.settings.prepaymentPercent = '30.00';
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await selectOrderTab(dialog);
  await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('250000');
  await expect(dialog.getByLabel('Предоплата', { exact: true })).toHaveValue(
    '75.000',
  );
  await expect(
    dialog.getByText(/Предоплата должна быть не меньше/),
  ).toHaveCount(0);
  await expect(dialog.getByLabel('Доплата', { exact: true })).toHaveValue(
    '175.000',
  );
});

test('money fields reject non-numeric characters', async ({
  page,
}, testInfo) => {
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await selectOrderTab(dialog);

  const productCost = dialog.getByLabel('Стоимость изделия', { exact: true });
  await productCost.pressSequentially('фывabc!@#$%^&*()_+=[]{};:/?');
  await expect(productCost).toHaveValue('');
  await productCost.pressSequentially('1234,56');
  await expect(productCost).toHaveValue('1.234,56');

  const deliveryCost = dialog.getByLabel('Стоимость доставки', {
    exact: true,
  });
  await deliveryCost.evaluate((input) => {
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', '12руб3,45₽');
    input.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: clipboard,
      }),
    );
  });
  await expect(deliveryCost).toHaveValue('123,45');

  const values = [
    ['Стоимость доставки', '1q2w3', '123', '123'],
    ['Стоимость сборки', 'руб', '12,34', '12,34'],
    ['Стоимость подъёма', 'z₽', '567,89', '567,89'],
    ['Предоплата', 'abc', '900,00', '900,00'],
  ] as const;

  for (const [label, invalidInput, validInput, expected] of values) {
    const field = dialog.getByLabel(label, { exact: true });
    await field.clear();
    await field.fill(invalidInput);
    await expect(field).toHaveValue('');
    await field.pressSequentially(validInput);
    await expect(field).toHaveValue(expected);
  }

  await dialog.screenshot({
    path: testInfo.outputPath('money-inputs.png'),
    animations: 'disabled',
  });
});

test('prepayment uses the configured rate and remaining payment is read-only', async ({
  page,
  api,
}, info) => {
  api.settings.prepaymentPercent = '70.00';
  api.settings.installmentPrepaymentPercent = '50.00';
  api.settings.installmentMaxValue = '1000.00';
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await selectOrderAssignments(page, dialog);
  await selectOrderTab(dialog);
  await expect(
    dialog.getByRole('tab', { name: 'Рассрочка', exact: true }),
  ).toHaveCount(0);
  const product = dialog.getByLabel('Стоимость изделия', { exact: true });
  const prepayment = dialog.getByLabel('Предоплата', { exact: true });
  const remainder = dialog.getByLabel('Доплата', { exact: true });
  await product.fill('1000');
  await expect(prepayment).toHaveValue('700');
  await expect(remainder).toHaveValue('300');
  await expect(remainder).toHaveAttribute('readonly', '');
  const installmentAlert = dialog.getByRole('note');
  await expect(installmentAlert).toBeVisible();
  await expect(installmentAlert).toContainText(
    'Рассрочка согласовывается с Елизаветой или Романом. Срок — от 2 до 8 месяцев. Сумма в рассрочку должна быть не больше 1 000,00 ₽.',
  );

  await dialog
    .getByRole('checkbox', { name: 'Рассрочка', exact: true })
    .check();
  await expect(prepayment).toHaveValue('500');
  await expect(remainder).toHaveCount(0);
  const period = dialog.getByLabel('Срок рассрочки', { exact: true });
  const sum = dialog.getByLabel('Сумма в рассрочку', { exact: true });
  const monthly = dialog.getByLabel('Ежемесячный платёж', {
    exact: true,
  });
  await expect(sum).toHaveValue('500');
  await expect(sum).toHaveAttribute('readonly', '');
  await period.fill('3');
  await expect(monthly).toHaveValue('166,67');
  await expect(monthly).toHaveAttribute('readonly', '');
  await expect(
    dialog.getByText('Сумма в рассрочку должна быть не больше 1 000,00 ₽.', {
      exact: true,
    }),
  ).toHaveCount(0);

  await prepayment.fill('499,99');
  await prepayment.blur();
  await expect(
    dialog.getByText(/Предоплата должна быть не меньше 500,00/),
  ).toBeVisible();
  await prepayment.fill('600');
  await product.fill('2000');
  await expect(prepayment).toHaveValue('600');
  await expect(sum).toHaveValue('1.400');
  await dialog
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    dialog.getByText('Сумма в рассрочку должна быть не больше 1 000,00 ₽.', {
      exact: true,
    }),
  ).toBeVisible();
  await sum.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await page.screenshot({
    path: info.outputPath('order-prepayment.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await prepayment.focus();
  await prepayment.blur();
  await expect(
    dialog.getByText(/Предоплата должна быть не меньше.*1.*000,00/),
  ).toBeVisible();
  await prepayment.fill('2000,01');
  await expect(
    dialog.getByText('Предоплата не может превышать стоимость изделия.'),
  ).toBeVisible();
});

for (const role of ['admin', 'designer'] satisfies Role[]) {
  test(`${role}: percentage costs calculate precisely until manual input and reset for new orders`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    api.allowMutations = true;
    api.settings.assemblyPercent = '8.75';
    api.settings.liftingPercent = '1.00';
    await page.goto('/orders');
    const open = page.getByRole('button', {
      name: 'Создать заказ',
      exact: true,
    });
    await open.click();
    const dialog = page.getByRole('dialog', {
      name: 'Создать заказ',
      exact: true,
    });
    await selectOrderAssignments(page, dialog);
    await selectOrderTab(dialog);
    const product = dialog.getByLabel('Стоимость изделия', { exact: true });
    const assembly = dialog.getByLabel('Стоимость сборки', { exact: true });
    const lifting = dialog.getByLabel('Стоимость подъёма', { exact: true });
    await product.fill('125000,50');
    await expect(assembly).toHaveValue('10.937,54');
    await expect(lifting).toHaveValue('1.250,01');
    await product.fill('200000');
    await expect(assembly).toHaveValue('17.500');
    await product.fill('9999999999,99');
    await expect(assembly).toHaveValue('875.000.000');
    await product.fill('0');
    await expect(assembly).toHaveValue('0');
    await product.fill('');
    await expect(assembly).toHaveValue('');
    await product.fill('125000,50');
    await expect(assembly).toHaveValue('10.937,54');
    await product.blur();
    await expect(
      dialog.getByText('Введите стоимость изделия.', { exact: true }),
    ).not.toBeVisible();
    await page.screenshot({
      path: info.outputPath('order-assembly-auto.png'),
      fullPage: true,
      animations: 'disabled',
    });

    // Re-entering the same amount still counts as manual input.
    await assembly.fill('10937,54');
    await lifting.fill('1250,01');
    await product.fill('200000');
    await expect(assembly).toHaveValue('10.937,54');
    await expect(lifting).toHaveValue('1.250,01');
    await assembly.fill('0');
    await product.fill('300000');
    await expect(assembly).toHaveValue('0');
    await assembly.fill('');
    await product.fill('400000');
    await expect(assembly).toHaveValue('');
    await dialog.getByLabel('Номер договора', { exact: true }).fill('СБ1');
    await dialog.getByLabel('Стоимость доставки', { exact: true }).fill('0');
    const submit = dialog.getByRole('button', {
      name: 'Создать заказ',
      exact: true,
    });
    await submit.click();
    await expect(
      dialog.getByText('Введите стоимость сборки.', { exact: true }),
    ).toBeVisible();
    await assembly.fill('1234,56');
    api.fail('POST', '/api/v1/orders', 'network');
    await submit.click();
    await expect(dialog.getByRole('alert')).toContainText(
      'Нет связи с сервером.',
    );
    await product.fill('500000');
    await expect(assembly).toHaveValue('1.234,56');
    api.recover('POST', '/api/v1/orders');
    await submit.click();
    await expect(dialog).not.toBeVisible();
    expect(api.mutations.at(-1)?.body).toMatchObject({
      productCost: '500000',
      assemblyCost: '1234.56',
      liftingCost: '1250.01',
    });

    await open.click();
    await selectOrderTab(dialog);
    await product.fill('1000');
    await expect(assembly).toHaveValue(/^87,50?$/);
    await expect(lifting).toHaveValue('10');
    await assembly.fill('1');
    await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await open.click();
    await selectOrderTab(dialog);
    await product.fill('2000');
    await expect(assembly).toHaveValue('175');
    await expect(lifting).toHaveValue('20');
    await selectOrderAssignments(page, dialog);
    await selectOrderTab(dialog);
    await dialog.getByLabel('Номер договора', { exact: true }).fill('СБ2');
    await dialog.getByLabel('Стоимость доставки', { exact: true }).fill('0');
    await submit.click();
    await expect(dialog).not.toBeVisible();
    expect(api.mutations.at(-1)?.body).toMatchObject({
      productCost: '2000',
      assemblyCost: '175.00',
      liftingCost: '20.00',
    });
  });
}

for (const percent of [null, '0.00', '100.00']) {
  test(`assembly cost handles configured percent ${percent}`, async ({
    page,
    api,
  }) => {
    api.settings.assemblyPercent = percent;
    await page.goto('/orders');
    await page
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Создать заказ',
      exact: true,
    });
    await selectOrderTab(dialog);
    await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('0,05');
    const assembly = dialog.getByLabel('Стоимость сборки', { exact: true });
    await expect(assembly).toHaveValue(
      percent === null ? '' : percent === '0.00' ? '0' : '0,05',
    );
    await assembly.press('ArrowUp');
    await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('200');
    await expect(assembly).toHaveValue(percent === '100.00' ? '1,05' : '1');
    await assembly.fill('10');
    await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('100');
    await expect(assembly).toHaveValue('10');
  });
}

for (const manual of [false, true]) {
  test(`late assembly settings preserve manual input: ${manual}`, async ({
    page,
    api,
  }) => {
    api.settings.assemblyPercent = '10.00';
    let release!: () => void;
    const response = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      '**/api/v1/factory-settings/assembly-percent',
      async (route) => {
        await response;
        await route.fulfill({
          json: { assemblyPercent: api.settings.assemblyPercent },
        });
      },
    );
    await page.goto('/orders');
    await page
      .getByRole('button', { name: 'Создать заказ', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Создать заказ',
      exact: true,
    });
    await selectOrderTab(dialog);
    const product = dialog.getByLabel('Стоимость изделия', { exact: true });
    const assembly = dialog.getByLabel('Стоимость сборки', { exact: true });
    await product.fill('1000');
    await expect(assembly).toHaveValue('');
    if (manual) await assembly.fill('25');
    const loaded = page.waitForResponse(
      '**/api/v1/factory-settings/assembly-percent',
    );
    release();
    await loaded;
    await expect(assembly).toHaveValue(manual ? '25' : '100');
    await product.fill('2000');
    await expect(assembly).toHaveValue(manual ? '25' : '200');
  });
}

test('assembly settings failure offers Russian retry without overwriting manual cost', async ({
  page,
  api,
}, info) => {
  api.settings.assemblyPercent = '8.00';
  const path = '/api/v1/factory-settings/assembly-percent';
  api.fail('GET', path, { status: 503, message: 'Settings unavailable' });
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await selectOrderTab(dialog);
  const alert = dialog.getByRole('alert');
  await expect(alert).toContainText('Не удалось загрузить процент сборки.');
  await expect(dialog).not.toContainText('Settings unavailable');
  await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('1000');
  const assembly = dialog.getByLabel('Стоимость сборки', { exact: true });
  await expect(assembly).toHaveValue('');
  await page.screenshot({
    path: info.outputPath('order-assembly-settings-error.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await assembly.fill('50');
  api.recover('GET', path);
  await alert.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(alert).not.toBeVisible();
  await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('2000');
  await expect(assembly).toHaveValue('50');
});

for (const role of ['admin', 'designer'] satisfies Role[]) {
  test(`${role}: compact actions, Russian tooltips and order dialogs`, async ({
    page,
    api,
  }, info) => {
    api.role = role;
    await page.goto('/orders');
    const create = page.getByRole('button', {
      name: 'Создать заказ',
      exact: true,
    });
    if (role !== 'admin' && role !== 'designer')
      await expect(create).toHaveCount(0);
    else await expect(create).toBeVisible();
    await expect(page.locator('.role-tag')).toHaveText(ROLE_LABELS[role]);
    const row = page.getByRole('row').filter({
      has: page.getByRole('cell', {
        name: fixtureOrder.contractNumber,
        exact: true,
      }),
    });
    const edit = row.getByRole('button', {
      name: `Редактировать заказ ${fixtureOrder.contractNumber}`,
      exact: true,
    });
    const payments = row.getByRole('button', {
      name: `Открыть платежи заказа ${fixtureOrder.number}`,
      exact: true,
    });
    const remove = row.getByRole('button', {
      name: `Удалить заказ ${fixtureOrder.contractNumber}`,
      exact: true,
    });
    await expect(edit).toBeVisible();
    await expect(edit).toHaveText('');
    await expect(edit.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(payments).toBeVisible();
    await expect(payments).toHaveText('');
    await expect(payments.locator('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    const actions = row.getByRole('cell').last();
    const controls = actions.locator('.ant-space');
    await expect(controls).toBeVisible();
    const actionBounds = await controls.evaluate((element) => {
      const group = element.getBoundingClientRect();
      const cell = element.closest('td')!.getBoundingClientRect();
      return {
        width: group.width,
        leftInset: group.left - cell.left,
        rightInset: cell.right - group.right,
      };
    });
    expect(actionBounds.width).toBeLessThanOrEqual(144);
    expect(actionBounds.leftInset).toBeGreaterThanOrEqual(0);
    expect(actionBounds.rightInset).toBeGreaterThanOrEqual(0);
    for (const label of ['Статус', 'Технолог', 'Дата и время установки']) {
      await expect(
        page.getByRole('columnheader', { name: label, exact: true }),
      ).toHaveCount(0);
    }
    await expect(page.getByRole('columnheader')).toHaveText([
      'Подробности',
      'Номер договора',
      'Стоимость',
      'Оплачено',
      'К оплате',
      'Дата доставки',
      'Дизайнер',
      'Телефон клиента',
      'Действия',
    ]);
    await expect(
      page.getByRole('columnheader', { name: 'Салон', exact: true }),
    ).toHaveCount(0);
    await expect(row).toContainText(
      new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency: 'RUB',
      }).format(131251.74),
    );
    await expect(
      page.getByRole('columnheader', {
        name: 'Стоимость доставки',
        exact: true,
      }),
    ).toHaveCount(0);
    await edit.hover();
    await expect(
      page.getByRole('tooltip', { name: 'Редактировать заказ', exact: true }),
    ).toBeVisible();
    await edit.click();
    const dialog = page.getByRole('dialog', {
      name: 'Редактировать заказ',
      exact: true,
    });
    await selectOrderTab(dialog);
    await expect(
      dialog.getByLabel('Номер договора', { exact: true }),
    ).toHaveValue('НШ2801');
    for (const label of [
      'Статус',
      'Технолог',
      'Дизайнер',
      'Дата и время установки',
    ]) {
      await expect(dialog.getByLabel(label, { exact: true })).toHaveCount(0);
    }
    await expect(
      dialog.getByLabel('Стоимость изделия', { exact: true }),
    ).toHaveValue(/125\.000,50?/);
    await expect(
      dialog.getByRole('checkbox', { name: 'Рассрочка', exact: true }),
    ).toBeChecked();
    if (role === 'admin')
      await page.screenshot({
        path: info.outputPath('order-edit.png'),
        fullPage: true,
        animations: 'disabled',
      });
    await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await payments.hover();
    await expect(
      page.getByRole('tooltip', { name: 'Платежи по заказу', exact: true }),
    ).toBeVisible();
    if (role === 'admin') {
      await expect(remove).toHaveText('');
      await remove.hover();
      await expect(
        page.getByRole('tooltip', { name: 'Удалить заказ', exact: true }),
      ).toBeVisible();
      await remove.click();
      const confirmation = page.getByRole('dialog', {
        name: 'Удалить заказ',
        exact: true,
      });
      await expect(confirmation).toContainText(
        `Заказ «${fixtureOrder.contractNumber}» будет удалён.`,
      );
      await confirmation
        .getByRole('button', { name: 'Отмена', exact: true })
        .click();
      await expect(confirmation).not.toBeVisible();
    } else {
      await expect(remove).toHaveCount(0);
      await expect(
        page.getByRole('link', { name: 'Сотрудники', exact: true }),
      ).toHaveCount(0);
      await page.goto('/users');
      await expect(page).toHaveURL(/\/orders$/);
      await page.goto('/orders');
    }
    await page.getByRole('heading', { name: 'Заказы', exact: true }).hover();
    await page.screenshot({
      path: info.outputPath('orders.png'),
      fullPage: true,
      animations: 'disabled',
    });
    const dimensions = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
    expect(api.mutations).toEqual([]);
  });
}

test('designer empty orders list offers order creation', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  api.orders = [];
  await page.goto('/orders');
  await expect(
    page.getByText('Заказов пока нет.', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Создать заказ', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Заказов пока нет. Создайте первый заказ.', { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('orders-empty-designer.png'),
    fullPage: true,
    animations: 'disabled',
  });
  expect(api.mutations).toEqual([]);
});

test('editing from the customer tab preserves unvisited order values', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${fixtureOrder.contractNumber}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await expect(
    dialog.getByRole('tab', { name: 'Клиент', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await dialog.getByLabel('Адрес', { exact: true }).fill('Москва, Тверская, 1');
  await dialog.screenshot({
    path: info.outputPath('order-edit-customer-tab.png'),
    animations: 'disabled',
  });
  await dialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  expect(api.mutations).toHaveLength(1);
  expect(api.mutations[0]).toMatchObject({
    method: 'PATCH',
    path: `/api/v1/orders/${fixtureOrder.id}`,
    body: {
      address: 'Москва, Тверская, 1',
      contractNumber: 'НШ2801',
      orderDate: fixtureOrder.orderDate,
      productCost: fixtureOrder.productCost,
      prepayment: fixtureOrder.prepayment,
      version: fixtureOrder.version,
    },
  });
});

test('editing preserves values on errors and refreshes the computed total', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.settings.assemblyPercent = '8.00';
  api.orders[0].contractNumber = fixtureOrder.contractNumber.toLowerCase();
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await selectOrderTab(dialog);
  await expect(
    dialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue('НШ2801');
  await dialog.getByLabel('Стоимость изделия', { exact: true }).fill('200000');
  await expect(
    dialog.getByLabel('Стоимость сборки', { exact: true }),
  ).toHaveValue('5.000,25');
  await dialog.getByLabel('Предоплата', { exact: true }).fill('100000');
  await dialog.getByLabel('Стоимость доставки', { exact: true }).fill('0,10');
  await dialog.getByLabel('Стоимость сборки', { exact: true }).fill('0,20');
  const path = `/api/v1/orders/${fixtureOrder.id}`;
  api.fail('PATCH', path, 'network');
  await dialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  await expect(
    dialog.getByLabel('Стоимость доставки', { exact: true }),
  ).toHaveValue(/0,10?/);
  api.fail('PATCH', path, {
    status: 409,
    message: 'Order has changed. Reload before editing.',
  });
  await dialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Заказ уже изменён другим сотрудником.',
  );
  await expect(dialog).not.toContainText('Order has changed');
  api.fail('PATCH', path, {
    status: 409,
    message: 'An order or contract with this number already exists.',
  });
  await dialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Заказ с таким номером договора уже существует.',
  );
  api.recover('PATCH', path);
  // Changing the field clears its server-side validation error.
  await dialog.getByLabel('Номер договора', { exact: true }).fill('нш2802');
  await expect(
    dialog.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue('НШ2802');
  await dialog.screenshot({
    path: info.outputPath('uppercase-contract-number.png'),
    animations: 'disabled',
  });
  await dialog
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByText('Заказ обновлён.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'НШ2802/Р', exact: true }),
  ).toBeVisible();
  expect(api.mutations[0].body).toMatchObject({
    version: 0,
    deliveryCost: '0.1',
    assemblyCost: '0.2',
  });
  for (const key of ['status', 'designerId', 'techId', 'installationAt']) {
    expect(api.mutations[0].body).not.toHaveProperty(key);
  }
  expect(api.orders[0]).toMatchObject({
    deliveryCost: '0.10',
    assemblyCost: '0.20',
  });
});

test('delete error permits retry and creation opens a fresh form afterwards', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Удалить заказ ${fixtureOrder.contractNumber}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Удалить заказ',
    exact: true,
  });
  const path = `/api/v1/orders/${fixtureOrder.id}`;
  api.fail('DELETE', path, 'network');
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  api.recover('DELETE', path);
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByText('Заказов пока нет. Создайте первый заказ.', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const create = page.getByRole('dialog', {
    name: 'Создать заказ',
    exact: true,
  });
  await expect(
    create.getByRole('heading', { name: 'Покупатель', exact: true }),
  ).toHaveCount(0);
  await expect(
    create.getByRole('combobox', { name: 'Покупатель', exact: true }),
  ).toBeVisible();
  await expect(create.getByRole('tab')).toHaveCount(3);
  await expect(
    create.getByRole('tab', { name: 'Клиент', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    create.getByRole('tab', { name: 'Заказ', exact: true }),
  ).toBeVisible();
  await expect(
    create.getByRole('tab', { name: 'Рассрочка', exact: true }),
  ).toHaveCount(0);
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    create.getByRole('tab', { name: 'Клиент', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    create.getByText('Выберите салон', { exact: true }),
  ).toBeVisible();
  await expect(
    create
      .locator('#customerId_help')
      .getByText('Выберите покупателя', { exact: true }),
  ).toBeVisible();
  await create.screenshot({
    path: info.outputPath('order-required-assignments.png'),
    animations: 'disabled',
  });
  await selectOrderAssignments(page, create);
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    create.getByRole('tab', { name: 'Заказ', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    create.getByText('Введите номер договора.', { exact: true }),
  ).toBeVisible();
  await expect(
    create.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue('');
  await expect(
    create.getByLabel('Номер договора', { exact: true }),
  ).toHaveAttribute('placeholder', 'Например, НШ2801');
  for (const label of [
    'Статус',
    'Технолог',
    'Дизайнер',
    'Дата и время установки',
  ]) {
    await expect(
      create.getByRole('combobox', { name: label, exact: true }),
    ).toHaveCount(0);
  }
  await create.getByLabel('Номер договора', { exact: true }).fill('НШ2803');
  await create
    .getByRole('checkbox', { name: 'Рассрочка', exact: true })
    .check();
  await create.getByLabel('Срок рассрочки', { exact: true }).fill('4');
  await create.getByLabel('Стоимость изделия', { exact: true }).fill('500000');
  await expect(
    create.getByLabel('Стоимость изделия', { exact: true }),
  ).toHaveValue('500.000');
  await create.getByLabel('Стоимость доставки', { exact: true }).fill('0');
  await create.getByLabel('Стоимость сборки', { exact: true }).fill('5000');
  await expect(
    create.getByLabel('Стоимость сборки', { exact: true }),
  ).toHaveValue('5.000');
  await page.screenshot({
    path: info.outputPath('order-create.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.fail('POST', '/api/v1/orders', {
    status: 403,
    message: 'You do not have access to this resource.',
  });
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(create.getByRole('alert')).toContainText(
    'Создавать заказы могут только дизайнер и администратор.',
  );
  await expect(
    create.getByLabel('Номер договора', { exact: true }),
  ).toHaveValue('НШ2803');
  api.recover('POST', '/api/v1/orders');
  await create
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(create).not.toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'НШ2803/Р', exact: true }),
  ).toBeVisible();
  for (const key of ['status', 'designerId', 'techId', 'installationAt']) {
    expect(api.mutations.at(-1)?.body).not.toHaveProperty(key);
  }
});

test('list failures show Russian recovery actions', async ({ page, api }) => {
  api.fail('GET', '/api/v1/orders', {
    status: 503,
    message: 'Database unavailable',
  });
  await page.goto('/orders');
  const alert = page
    .getByRole('region', { name: 'Заказы', exact: true })
    .getByRole('alert');
  await expect(alert).toContainText(
    'Не удалось загрузить заказы. Попробуйте ещё раз.',
    { timeout: 15000 },
  );
  await expect(
    page.getByText('Database unavailable', { exact: true }),
  ).toHaveCount(0);
  api.recover('GET', '/api/v1/orders');
  await alert.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(
    page.getByRole('cell', {
      name: `${fixtureOrder.number}/Р`,
      exact: true,
    }),
  ).toBeVisible();
});

test('order date and production days remain editable and lifting is separate from services', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  // In Los Angeles it is still October 9; Moscow is already October 10.
  await page.clock.install({ time: new Date('2026-10-10T00:30:00Z') });
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const form = page.getByRole('dialog', { name: 'Создать заказ', exact: true });
  await selectOrderAssignments(page, form);
  await selectOrderTab(form);
  const date = form.getByLabel('Дата оформления', { exact: true });
  const productionDays = form.getByLabel('Срок изготовления, рабочих дней', {
    exact: true,
  });
  await expect(date).toHaveValue('10.10.2026');
  await expect(productionDays).toHaveValue('25');
  await productionDays.fill('0');
  await productionDays.press('Tab');
  await expect(productionDays).toHaveValue('1');
  await expect(
    form.getByLabel('Стоимость подъёма', { exact: true }),
  ).toHaveValue('');
  await date.fill('01.09.2026');
  await date.press('Enter');
  await productionDays.fill('35');
  await form.getByLabel('Номер договора', { exact: true }).fill('НШ3001');
  await form.getByLabel('Стоимость изделия', { exact: true }).fill('500000');
  await form.getByLabel('Стоимость доставки', { exact: true }).fill('1000');
  await form.getByLabel('Стоимость сборки', { exact: true }).fill('2000');
  await form.getByLabel('Стоимость подъёма', { exact: true }).fill('5000,25');
  await expect(
    form.getByLabel('Стоимость подъёма', { exact: true }),
  ).toHaveValue('5.000,25');
  await form
    .getByLabel('Стоимость подъёма', { exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    form.getByRole('button', { name: 'Создать заказ', exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: info.outputPath('order-date-lifting.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await form
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  expect(api.mutations[0].body).toMatchObject({
    orderDate: '2026-09-01',
    productionDays: 35,
    liftingCost: '5000.25',
  });
  expect(api.orders[0]).toMatchObject({
    deliveryCost: '1000.00',
    assemblyCost: '2000.00',
  });
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: 'НШ3001', exact: true }) });
  await expect(row).toContainText(
    new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'RUB',
    }).format(503000),
  );
  await row
    .getByRole('button', {
      name: 'Показать подробности заказа НШ3001',
      exact: true,
    })
    .click();
  const details = page.getByLabel('Подробная информация о заказе НШ3001');
  await expect(details).toContainText('01.09.2026');
  await expect(details).toContainText('Подъём');
  await expect(details).toContainText('5 000,25 ₽');
  await row
    .getByRole('button', { name: 'Редактировать заказ НШ3001', exact: true })
    .click();
  const edit = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await selectOrderTab(edit);
  await expect(edit.getByLabel('Дата оформления', { exact: true })).toHaveValue(
    '01.09.2026',
  );
  await expect(
    edit.getByLabel('Срок изготовления, рабочих дней', { exact: true }),
  ).toHaveValue('35');
  await expect(
    edit.getByLabel('Стоимость подъёма', { exact: true }),
  ).toHaveValue('5.000,25');
  await edit.getByLabel('Дата оформления', { exact: true }).fill('02.09.2026');
  await edit.getByLabel('Дата оформления', { exact: true }).press('Enter');
  await edit
    .getByLabel('Срок изготовления, рабочих дней', { exact: true })
    .fill('40');
  await edit.getByLabel('Стоимость подъёма', { exact: true }).fill('0,20');
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(edit).not.toBeVisible();
  expect(api.orders[0]).toMatchObject({
    orderDate: '2026-09-02',
    productionDays: 40,
    liftingCost: '0.20',
    deliveryCost: '1000.00',
    assemblyCost: '2000.00',
  });
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await selectOrderTab(form);
  await expect(date).toHaveValue('10.10.2026');
  await expect(productionDays).toHaveValue('25');
});

test('orders display preserved historical overpayments separately from informational lifting', async ({
  page,
  api,
}, info) => {
  const order = api.orders[0];
  order.hasFurniture = false;
  order.hasInstallment = false;
  order.productCost = '0.00';
  order.prepayment = '0.00';
  order.deliveryCost = '100.00';
  order.assemblyCost = '20.00';
  order.totalCost = '120.00';
  order.paidAmount = '150.25';
  order.balance = '-30.25';
  order.liftingCost = '30.25';
  await page.goto('/orders');
  await expect(
    page.getByRole('cell', { name: 'Переплата: 30,25 ₽', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: `Показать подробности заказа ${fixtureOrder.number}`,
      exact: true,
    })
    .click();
  const details = page.getByLabel(
    `Подробная информация о заказе ${fixtureOrder.number}`,
  );
  const costs = details.locator('.order-cost-columns');
  await expect(
    costs
      .locator('.ant-descriptions-row')
      .filter({ hasText: 'Общая стоимость' }),
  ).toContainText('120,00 ₽');
  await expect(
    costs.locator('.ant-descriptions-row').filter({ hasText: 'Переплата' }),
  ).toContainText('30,25 ₽');
  await expect(
    costs.locator('.ant-descriptions-row').filter({ hasText: 'Подъём' }),
  ).toContainText('30,25 ₽');
  await costs.screenshot({
    path: info.outputPath('order-informational-lifting-overpayment.png'),
  });
});

test('document preflight reviews stored customer data, retries failures and opens missing order fields for a designer', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  const contract = api.orders[0].contracts[0];
  let failed = true;
  await page.route('**/api/v1/contracts/*/documents/check', (route) =>
    route.fulfill(
      failed
        ? { status: 500, json: { message: 'Internal error.' } }
        : {
            json: {
              orderVersion: api.orders[0].version,
              contractNumber: contract.number,
              customerName: 'Сохранённый Покупатель',
              totalAmount: contract.totalAmount,
              prepayment: contract.requiredPrepayment,
              warnings: [
                {
                  key: 'customer_passport_number',
                  label: 'Паспорт покупателя',
                  source: 'customer',
                },
                {
                  key: 'customer_address',
                  label: 'Адрес доставки',
                  source: 'order',
                },
                {
                  key: 'seller_bank_name',
                  label: 'Банк продавца',
                  source: 'template',
                },
              ],
            },
          },
    ),
  );
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  await page
    .getByRole('button', {
      name: `Сформировать договор ${contract.number}`,
      exact: true,
    })
    .click();
  const review = page.getByRole('dialog', {
    name: 'Скачать договор?',
    exact: true,
  });
  await expect(
    review.getByRole('button', { name: 'Создать и скачать PDF', exact: true }),
  ).toBeDisabled();
  await expect(review.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  failed = false;
  await review
    .getByRole('button', { name: 'Повторить проверку договора', exact: true })
    .click();
  await expect(
    review.getByText('Покупатель: Сохранённый Покупатель'),
  ).toBeVisible();
  await expect(
    review.getByText('Паспорт покупателя', { exact: true }),
  ).toBeVisible();
  await expect(
    review.getByText('Адрес доставки', { exact: true }),
  ).toBeVisible();
  await expect(
    review.getByRole('link', { name: 'Открыть настройки договоров' }),
  ).toHaveCount(0);
  await expect(
    review.getByText('Попросите администратора', { exact: false }),
  ).toBeVisible();
  await expect(
    review.getByRole('button', { name: 'Создать и скачать PDF', exact: true }),
  ).toBeEnabled();
  await expect(
    review.getByRole('button', { name: 'Создать и скачать PDF', exact: true }),
  ).toBeInViewport();
  await review.screenshot({
    path: info.outputPath('document-preflight-warnings.png'),
    animations: 'disabled',
  });
  await review
    .getByRole('button', { name: 'Заполнить данные заказа', exact: true })
    .click();
  await expect(review).toHaveCount(0);
  const editor = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await expect(editor.getByLabel('Адрес', { exact: true })).toBeVisible();
  expect(api.mutations).toHaveLength(0);
});

test('document preflight rejects a stale reviewed version and requires refresh and another confirmation', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  const contract = api.orders[0].contracts[0];
  const version = api.orders[0].version;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Открыть список договоров заказа ${api.orders[0].number}`,
    })
    .click();
  const documents = page.getByRole('dialog', {
    name: `Договоры заказа ${api.orders[0].number}`,
    exact: true,
  });
  await documents
    .getByRole('button', {
      name: `Сформировать договор ${contract.number}`,
      exact: true,
    })
    .click();
  const review = page.getByRole('dialog', {
    name: 'Скачать договор?',
    exact: true,
  });
  await expect(
    review.getByRole('button', { name: 'Создать и скачать PDF', exact: true }),
  ).toBeEnabled();
  api.orders[0] = { ...api.orders[0], version: version + 1 };
  const request = page.waitForRequest(
    (req) =>
      req.method() === 'POST' &&
      req.url().endsWith(`/contracts/${contract.id}/documents`),
  );
  await review
    .getByRole('button', { name: 'Создать и скачать PDF', exact: true })
    .click();
  expect((await request).postDataJSON()).toEqual({
    expectedOrderVersion: version,
  });
  await expect(documents.getByRole('alert')).toContainText(
    'Данные заказа изменились.',
  );
  const conflictText = documents.getByText(
    'Данные заказа изменились. Обновите список и проверьте договор заново.',
    { exact: true },
  );
  const conflictBounds = await conflictText.boundingBox();
  expect(conflictBounds?.width).toBeGreaterThan(160);
  await expect(
    documents.getByRole('button', {
      name: 'Обновить данные договоров',
      exact: true,
    }),
  ).toBeInViewport();
  expect(api.mutations).toHaveLength(0);
  await expect(
    page
      .locator('.ant-message')
      .getByText(
        'Данные заказа изменились. Обновите список и проверьте договор заново.',
        { exact: true },
      ),
  ).toBeHidden();
  await page.screenshot({
    path: info.outputPath('document-stale-review.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await documents
    .getByRole('button', { name: 'Обновить данные договоров', exact: true })
    .click();
  await expect(documents.getByRole('alert')).toHaveCount(0);
  expect(api.mutations).toHaveLength(0);
  await documents
    .getByRole('button', {
      name: `Сформировать договор ${contract.number}`,
      exact: true,
    })
    .click();
  await expect(
    review.getByRole('button', { name: 'Создать и скачать PDF', exact: true }),
  ).toBeEnabled();
  const download = page.waitForEvent('download');
  await review
    .getByRole('button', { name: 'Создать и скачать PDF', exact: true })
    .click();
  await download;
  expect(api.mutations.at(-1)?.body).toEqual({
    expectedOrderVersion: version + 1,
  });
});
