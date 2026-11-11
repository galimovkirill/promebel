import type { Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { selectOrderAssignments, fillOrderDeliveryRange } from './order-form';

async function select(page: Page, form: Locator, label: string, value: string) {
  const control = form.getByRole('combobox', { name: label, exact: true });
  await expect(control).toBeEnabled();
  await control.press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option-content')
    .filter({ hasText: new RegExp(`^${value}$`) })
    .click();
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
}
async function choose(
  page: Page,
  form: Locator,
  cover = 'Жаккард',
  selection: { series?: string; model?: string; length?: string } = {},
) {
  const { series = 'Optimal', model = 'Clipper', length = '1900' } = selection;
  for (const [label, value] of [
    ['Серия', series],
    ['Модель', model],
    ['Ширина (мм)', '800'],
    ['Длина (мм)', length],
    ['Чехол', cover],
  ])
    await select(page, form, label, value);
}

test('order mattress catalogue creation uses stored prices and retains selections through errors', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  api.allowMutations = true;
  api.fail('GET', '/api/v1/mattresses', {
    status: 503,
    message: 'Unavailable',
  });
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const form = page.getByRole('dialog', { name: 'Создать заказ', exact: true });
  await selectOrderAssignments(page, form);
  await fillOrderDeliveryRange(form);
  await form
    .getByRole('checkbox', { name: 'Добавить договор на изделие', exact: true })
    .uncheck();
  await form.getByLabel('Номер договора', { exact: true }).fill('КАТАЛОГ-1');
  await form.getByLabel('Стоимость доставки', { exact: true }).fill('0');
  await form.getByLabel('Стоимость сборки', { exact: true }).fill('0');
  await form.getByLabel('Стоимость подъёма', { exact: true }).fill('0');
  await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await expect(
    form.getByText('Не удалось загрузить каталог матрасов.', { exact: true }),
  ).toBeVisible();
  await form
    .getByRole('button', { name: 'Добавить договор на матрас' })
    .click();
  await expect(
    form.getByRole('combobox', { name: 'Серия', exact: true }),
  ).toBeDisabled();
  api.recover('GET', '/api/v1/mattresses');
  await form
    .getByRole('button', { name: 'Повторить загрузку каталога' })
    .click();
  await choose(page, form);
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
  await expect(
    form.getByLabel('Цена за единицу', { exact: true }),
  ).toHaveAttribute('readonly', '');
  await expect(
    form.getByText(api.catalogue.models[0].description, { exact: true }),
  ).toBeVisible();
  await form.getByLabel('Количество', { exact: true }).fill('2');
  await form.getByLabel('Предоплата за матрас', { exact: true }).fill('10000');
  api.catalogue.models[0].variants[0].unitPrice = '16000.00';
  api.fail('POST', '/api/v1/orders', {
    status: 409,
    message:
      'Цена матраса изменилась. Обновите каталог и выберите вариант повторно.',
  });
  await form
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(
    form.getByText(
      'Цена матраса изменилась. Обновите каталог и выберите вариант повторно.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(form.getByLabel('Количество', { exact: true })).toHaveValue('2');
  api.recover('POST', '/api/v1/orders');
  await expect(
    form.getByRole('button', {
      name: 'Обновить каталог матрасов',
      exact: true,
    }),
  ).toHaveCount(0);
  await form.getByRole('button', { name: 'Применить актуальную цену' }).click();
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '16.000',
  );
  await form.screenshot({
    path: info.outputPath('order-mattress-selection.png'),
    animations: 'disabled',
  });
  await form
    .getByRole('combobox', { name: 'Серия', exact: true })
    .scrollIntoViewIfNeeded();
  await form.screenshot({
    path: info.outputPath('order-mattress-selection-top.png'),
    animations: 'disabled',
  });
  await form
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  expect(api.mutations.at(-1)?.body).toMatchObject({
    hasFurniture: false,
    mattresses: [
      {
        catalogueVariantId: api.catalogue.models[0].variants[0].id,
        series: 'Optimal',
        widthMm: 800,
        lengthMm: 1900,
        cover: 'Жаккард',
        quantity: 2,
        unitPrice: '16000.00',
        requiredPrepayment: '10000',
      },
    ],
  });
});

test('order mattress catalogue resets dependent choices and keeps rows independent', async ({
  page,
}) => {
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const form = page.getByRole('dialog', { name: 'Создать заказ', exact: true });
  await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await form
    .getByRole('button', { name: 'Добавить договор на матрас' })
    .click();
  const first = form.locator('.mattress-contract-card').nth(0);
  await choose(page, first);
  await select(page, first, 'Длина (мм)', '2000');
  await expect(
    first.getByLabel('Цена за единицу', { exact: true }),
  ).toHaveValue('');
  await select(page, first, 'Чехол', 'Трикотаж');
  await form
    .getByRole('button', { name: 'Добавить договор на матрас' })
    .click();
  const second = form.locator('.mattress-contract-card').nth(1);
  await choose(page, second);
  await expect(
    first.getByLabel('Цена за единицу', { exact: true }),
  ).toHaveValue('18.430');
  await expect(
    second.getByLabel('Цена за единицу', { exact: true }),
  ).toHaveValue('15.850');
  await first
    .getByRole('button', { name: 'Удалить договор на матрас 1', exact: true })
    .click();
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
  await expect(
    form.locator('.ant-select-selection-item').filter({ hasText: /^Жаккард$/ }),
  ).toBeVisible();
  await form.getByLabel('Количество', { exact: true }).fill('3');
  await expect(
    form.locator('.ant-select-selection-item').filter({ hasText: /^Жаккард$/ }),
  ).toBeVisible();
});

test('order mattress catalogue shows empty state without manual replacement fields', async ({
  page,
  api,
}, info) => {
  api.catalogue.models = [];
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Создать заказ', exact: true })
    .click();
  const form = page.getByRole('dialog', { name: 'Создать заказ', exact: true });
  await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await expect(
    form.getByText('В каталоге нет доступных матрасов.', { exact: true }),
  ).toBeVisible();
  await form
    .getByRole('button', { name: 'Добавить договор на матрас' })
    .click();
  await select(page, form, 'Серия', 'Optimal');
  await form.getByRole('combobox', { name: 'Модель', exact: true }).click();
  await expect(
    page.locator('.ant-select-dropdown:visible .ant-empty-description'),
  ).toHaveText('Нет данных');
  await page.keyboard.press('Escape');
  await form.screenshot({
    path: info.outputPath('order-mattress-empty.png'),
    animations: 'disabled',
  });
  await expect(
    form.getByRole('spinbutton', { name: 'Ширина (мм)', exact: true }),
  ).toHaveCount(0);
});

test('order mattress catalogue preserves historical details and offers an explicit replacement', async ({
  page,
  api,
}, info) => {
  const base = structuredClone(api.orders[0].contracts[0]);
  api.orders[0].contracts.push({
    ...base,
    id: 'legacy-mattress',
    kind: 'mattress',
    number: 'НШ2801/М-1',
    mattressDetails: {
      catalogueVariantId: null,
      modelName: null,
      modelDescription: null,
      series: 'Историческая серия',
      widthMm: 900,
      lengthMm: 1950,
      cover: 'Старый чехол',
      quantity: 1,
      unitPrice: '12000.00',
    },
  });
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  const form = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await expect(
    form.getByText('Историческая серия', { exact: true }),
  ).toBeVisible();
  await expect(form.getByText('900 × 1950 мм', { exact: true })).toBeVisible();
  await expect(
    form.getByText('Не указана в историческом договоре', { exact: true }),
  ).toBeVisible();
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '12.000',
  );
  await expect(
    form.getByRole('combobox', { name: 'Серия', exact: true }),
  ).toHaveCount(0);
  await form.screenshot({
    path: info.outputPath('order-mattress-historical.png'),
    animations: 'disabled',
  });
  await form
    .getByRole('button', { name: 'Выбрать другой матрас', exact: true })
    .click();
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '',
  );
  await choose(page, form);
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
});

test('order mattress catalogue restores agreed snapshots when reselecting the original variant', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  const model = api.catalogue.models[0];
  const variant = model.variants[0];
  const saved = {
    catalogueVariantId: variant.id,
    modelName: model.name,
    modelDescription: model.description,
    series: 'Optimal',
    widthMm: 800,
    lengthMm: 1900,
    cover: 'Жаккард',
    quantity: 1,
    unitPrice: variant.unitPrice,
  };
  api.orders[0].contracts.push({
    ...structuredClone(api.orders[0].contracts[0]),
    id: '70000000-0000-4000-8005-000000000001',
    kind: 'mattress',
    number: 'НШ2801/М-1',
    totalAmount: variant.unitPrice,
    requiredPrepayment: '5000.00',
    mattressDetails: saved,
  });
  variant.unitPrice = '17000.00';
  model.description = 'Обновлённое описание для новых заказов.';
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  const form = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await fillOrderDeliveryRange(form);
  await form
    .getByLabel('Комментарий', { exact: true })
    .fill('Черновик заказа сохранён');
  await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await form.getByLabel('Количество', { exact: true }).fill('2');
  await form.getByLabel('Предоплата за матрас', { exact: true }).fill('6000');
  await form
    .getByRole('button', { name: 'Выбрать другой матрас', exact: true })
    .click();
  await choose(page, form);
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
  await expect(
    form.getByText(saved.modelDescription, { exact: true }),
  ).toBeVisible();
  await expect(
    form.getByRole('combobox', { name: 'Серия', exact: true }),
  ).toHaveCount(0);
  await form
    .getByRole('button', { name: 'Выбрать другой матрас', exact: true })
    .click();
  await choose(page, form, 'Трикотаж');
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '18.430',
  );
  await form
    .getByRole('button', { name: 'Оставить сохранённый матрас', exact: true })
    .scrollIntoViewIfNeeded();
  await form.screenshot({
    path: info.outputPath('mattress-cancel-replacement.png'),
    animations: 'disabled',
  });
  await form
    .getByRole('button', { name: 'Оставить сохранённый матрас', exact: true })
    .click();
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
  await expect(form.getByLabel('Количество', { exact: true })).toHaveValue('2');
  await expect(
    form.getByLabel('Предоплата за матрас', { exact: true }),
  ).toHaveValue('6.000');
  await form.screenshot({
    path: info.outputPath('mattress-retained-snapshot.png'),
    animations: 'disabled',
  });
  await form
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  expect(api.mutations.at(-1)?.body).toMatchObject({
    comment: 'Черновик заказа сохранён',
    mattresses: [
      {
        id: '70000000-0000-4000-8005-000000000001',
        catalogueVariantId: saved.catalogueVariantId,
        series: saved.series,
        widthMm: saved.widthMm,
        lengthMm: saved.lengthMm,
        cover: saved.cover,
        unitPrice: saved.unitPrice,
        quantity: 2,
        requiredPrepayment: '6000',
      },
    ],
  });
});

for (const archived of ['variant', 'cover', 'model', 'series'] as const) {
  test(`order mattress catalogue clears archived ${archived} choices without discarding other drafts`, async ({
    page,
    api,
  }, info) => {
    api.allowMutations = true;
    const original = api.catalogue.models[0];
    const otherSeriesId = '60000000-0000-4000-8001-000000000009';
    api.catalogue.series.push({
      ...structuredClone(api.catalogue.series[0]),
      id: otherSeriesId,
      name: 'Comfort',
    });
    api.catalogue.models.push({
      ...structuredClone(original),
      id: '60000000-0000-4000-8003-000000000009',
      seriesId: otherSeriesId,
      name: 'Dream',
      variants: original.variants.map((variant, index) => ({
        ...variant,
        id: `60000000-0000-4000-8004-${String(index + 11).padStart(12, '0')}`,
      })),
    });
    await page.goto('/orders');
    await page
      .getByRole('button', {
        name: `Редактировать заказ ${api.orders[0].contractNumber}`,
        exact: true,
      })
      .click();
    const form = page.getByRole('dialog', {
      name: 'Редактировать заказ',
      exact: true,
    });
    await fillOrderDeliveryRange(form);
    await form
      .getByLabel('Комментарий', { exact: true })
      .fill('Другие изменения заказа');
    await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
    await form
      .getByRole('button', { name: 'Добавить договор на матрас', exact: true })
      .click();
    const first = form.locator('.mattress-contract-card').nth(0);
    await choose(page, first);
    await first.getByLabel('Количество', { exact: true }).fill('2');
    await first
      .getByLabel('Предоплата за матрас', { exact: true })
      .fill('5000');
    await form
      .getByRole('button', { name: 'Добавить договор на матрас', exact: true })
      .click();
    const second = form.locator('.mattress-contract-card').nth(1);
    await choose(page, second, 'Трикотаж', {
      series: 'Comfort',
      model: 'Dream',
    });
    await second
      .getByLabel('Предоплата за матрас', { exact: true })
      .fill('3000');
    if (archived === 'variant') {
      api.fail('GET', '/api/v1/mattresses', {
        status: 503,
        message: 'Unavailable',
      });
      await page.evaluate(() => {
        window.dispatchEvent(new Event('offline'));
        window.dispatchEvent(new Event('online'));
      });
      await expect(
        form.getByText('Не удалось загрузить каталог матрасов.', {
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        first.getByLabel('Цена за единицу', { exact: true }),
      ).toHaveValue('15.850');
      api.recover('GET', '/api/v1/mattresses');
    }
    if (archived === 'variant') original.variants[0].isActive = false;
    if (archived === 'cover') api.catalogue.covers[0].isActive = false;
    if (archived === 'model') original.isActive = false;
    if (archived === 'series') api.catalogue.series[0].isActive = false;
    const endpoint = `/api/v1/orders/${api.orders[0].id}`;
    api.fail('PATCH', endpoint, {
      status: 400,
      message:
        'Выбранный матрас больше недоступен. Обновите каталог и выберите другой вариант.',
    });
    await form
      .getByRole('button', { name: 'Сохранить изменения', exact: true })
      .click();
    await expect(
      first.getByText(
        'Выбранный вариант больше недоступен. Выберите другой матрас.',
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      first.getByLabel('Цена за единицу', { exact: true }),
    ).toHaveValue('');
    await expect(
      first
        .locator('.ant-select-selection-item')
        .filter({ hasText: /60000000-/ }),
    ).toHaveCount(0);
    await expect(first.getByLabel('Количество', { exact: true })).toHaveValue(
      '2',
    );
    await expect(
      first.getByLabel('Предоплата за матрас', { exact: true }),
    ).toHaveValue('5.000');
    await expect(
      second.getByLabel('Цена за единицу', { exact: true }),
    ).toHaveValue('18.430');
    await expect(
      second
        .locator('.ant-select-selection-item')
        .filter({ hasText: /^Трикотаж$/ }),
    ).toBeVisible();
    api.recover('PATCH', endpoint);
    await form
      .getByRole('button', { name: 'Сохранить изменения', exact: true })
      .click();
    await expect(
      first
        .getByRole('alert')
        .filter({ hasText: 'Выберите матрас, размер и чехол из каталога.' }),
    ).toBeVisible();
    expect(api.mutations).toHaveLength(0);
    if (archived === 'variant') {
      await first
        .getByRole('alert')
        .filter({ hasText: 'Выберите матрас, размер и чехол из каталога.' })
        .scrollIntoViewIfNeeded();
      await form.screenshot({
        path: info.outputPath('mattress-unavailable-selection.png'),
        animations: 'disabled',
      });
    }
    await choose(page, first, 'Трикотаж', {
      series: 'Comfort',
      model: 'Dream',
      length: '1950',
    });
    await form
      .getByRole('button', { name: 'Сохранить изменения', exact: true })
      .click();
    await expect(form).not.toBeVisible();
    const alternative = api.catalogue.models[1].variants.find(
      (variant) =>
        variant.lengthMm === 1950 &&
        variant.coverId === api.catalogue.covers[1].id,
    )!;
    expect(api.mutations.at(-1)?.body).toMatchObject({
      comment: 'Другие изменения заказа',
      mattresses: [
        {
          catalogueVariantId: alternative.id,
          quantity: 2,
          requiredPrepayment: '5000',
          unitPrice: alternative.unitPrice,
        },
        {
          catalogueVariantId: api.catalogue.models[1].variants[1].id,
          quantity: 1,
          requiredPrepayment: '3000',
          unitPrice: '18430.00',
        },
      ],
    });
  });
}

test('order mattress catalogue preserves archived snapshots and saves a different active replacement', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  const original = api.catalogue.models[0];
  const variant = original.variants[0];
  api.orders[0].contracts.push({
    ...structuredClone(api.orders[0].contracts[0]),
    id: '70000000-0000-4000-8005-000000000002',
    kind: 'mattress',
    number: 'НШ2801/М-1',
    totalAmount: variant.unitPrice,
    requiredPrepayment: '5000.00',
    mattressDetails: {
      catalogueVariantId: variant.id,
      modelName: original.name,
      modelDescription: original.description,
      series: 'Optimal',
      widthMm: 800,
      lengthMm: 1900,
      cover: 'Жаккард',
      quantity: 1,
      unitPrice: variant.unitPrice,
    },
  });
  const alternative = {
    ...structuredClone(original),
    id: '60000000-0000-4000-8003-000000000009',
    name: 'Dream',
    variants: original.variants.map((entry, index) => ({
      ...entry,
      id: `60000000-0000-4000-8004-${String(index + 11).padStart(12, '0')}`,
    })),
  };
  api.catalogue.models.push(alternative);
  original.isActive = false;
  await page.goto('/orders');
  await page
    .getByRole('button', {
      name: `Редактировать заказ ${api.orders[0].contractNumber}`,
      exact: true,
    })
    .click();
  const form = page.getByRole('dialog', {
    name: 'Редактировать заказ',
    exact: true,
  });
  await form.getByRole('tab', { name: 'Матрасы', exact: true }).click();
  await expect(
    form.getByText(original.description, { exact: true }),
  ).toBeVisible();
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '15.850',
  );
  await form.getByLabel('Количество', { exact: true }).fill('2');
  await form
    .getByRole('button', { name: 'Выбрать другой матрас', exact: true })
    .click();
  await choose(page, form, 'Трикотаж', { model: 'Dream' });
  await expect(form.getByLabel('Цена за единицу', { exact: true })).toHaveValue(
    '18.430',
  );
  await form
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click();
  await expect(form).not.toBeVisible();
  expect(api.mutations.at(-1)?.body).toMatchObject({
    mattresses: [
      {
        id: '70000000-0000-4000-8005-000000000002',
        catalogueVariantId: alternative.variants[1].id,
        series: 'Optimal',
        widthMm: 800,
        lengthMm: 1900,
        cover: 'Трикотаж',
        unitPrice: '18430.00',
        quantity: 2,
        requiredPrepayment: '5000.00',
      },
    ],
  });
});
