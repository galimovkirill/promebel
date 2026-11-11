import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

function saveButton(page: Page) {
  return page
    .getByRole('dialog', {
      name: /^(Редактировать|Добавить) (модель|серию|чехол)$/,
    })
    .getByRole('button', {
      name: /^(Сохранить изменения|Добавить модель|Добавить серию|Добавить чехол)$/,
    });
}

test('mattress catalogue edits prices, repeats lengths and preserves values after reload', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Открыть разделы управления' })
    .click();
  await page.getByRole('link', { name: 'Матрасы', exact: true }).click();
  await expect(page).toHaveURL(/\/mattresses$/);
  await expect(
    page.getByRole('heading', { name: 'Матрасы', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Редактировать Clipper' }).click();
  await page
    .getByLabel('Описание модели', { exact: true })
    .fill('Новое описание модели');
  await page
    .getByLabel('Цена Жаккард 800 × 1900', { exact: true })
    .fill('46000');
  await page
    .getByRole('button', { name: 'Повторить цены первой длины' })
    .click();
  await expect(
    page.getByLabel('Цена Жаккард 800 × 2000', { exact: true }),
  ).toHaveValue('46.000');
  await expect(
    page
      .getByRole('dialog', { name: 'Редактировать модель', exact: true })
      .getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeInViewport();
  await expect(saveButton(page)).toBeInViewport();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('mattress-price-editor.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await saveButton(page).click();
  await expect(page.getByText('Каталог матрасов сохранён.')).toBeVisible();
  expect(api.mutations[0].body?.description).toBe('Новое описание модели');
  expect(
    api.catalogue.models[0].variants
      .filter((v) => v.coverId === api.catalogue.covers[0].id)
      .map((v) => v.unitPrice),
  ).toEqual(['46000.00', '46000.00', '46000.00']);
  await page.reload();
  await expect(page.getByText('Новое описание модели')).toBeVisible();
  await page.screenshot({
    path: info.outputPath('mattress-catalogue.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('mattress catalogue recovers load/save errors and stale edits without losing drafts', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.fail('GET', '/api/v1/mattresses', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto('/mattresses');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  api.recover('GET', '/api/v1/mattresses');
  await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  await page.getByRole('button', { name: 'Редактировать Clipper' }).click();
  await page
    .getByLabel('Описание модели', { exact: true })
    .fill('Несохранённое описание');
  const modelPath = `/api/v1/mattresses/models/${api.catalogue.models[0].id}`;
  api.fail('PATCH', modelPath, 'network');
  await saveButton(page).click();
  await expect(page.getByRole('alert')).toContainText('Нет связи с сервером.');
  await expect(page.getByLabel('Описание модели', { exact: true })).toHaveValue(
    'Несохранённое описание',
  );
  api.recover('PATCH', modelPath);
  api.catalogue.models[0].version = 1;
  api.catalogue.models[0].description = 'Изменение другого администратора';
  await saveButton(page).click();
  await expect(page.getByRole('alert')).toContainText('Каталог уже изменён.');
  await expect(saveButton(page)).toBeDisabled();
  await page.screenshot({
    path: info.outputPath('mattress-conflict.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: 'Загрузить актуальные данные' })
    .click();
  await page.getByRole('button', { name: 'Загрузить', exact: true }).click();
  await expect(page.getByLabel('Описание модели', { exact: true })).toHaveValue(
    'Изменение другого администратора',
  );
  await saveButton(page).click();
  await expect(page.getByText('Каталог матрасов сохранён.')).toBeVisible();
});

test('mattress catalogue creates series, cover and model, validates price and archives/restores', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  await page.goto('/mattresses');
  await page.getByRole('tab', { name: 'Серии', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить серию' }).click();
  await page.getByLabel('Название серии', { exact: true }).fill('Новая серия');
  await saveButton(page).click();
  await expect(
    page.getByRole('button', { name: 'Редактировать Новая серия' }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Чехлы', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить чехол' }).click();
  await page.getByLabel('Название чехла', { exact: true }).fill('Новый чехол');
  await saveButton(page).click();
  await expect(
    page.getByRole('button', { name: 'Редактировать Новый чехол' }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Модели', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить модель' }).click();
  await page
    .getByLabel('Название модели', { exact: true })
    .fill('Новая модель');
  await page
    .getByLabel('Описание модели', { exact: true })
    .fill('Описание новой модели');
  await page
    .getByRole('button', { name: 'Добавить размеры', exact: true })
    .click();
  await page.getByLabel('Доступен Жаккард 800 × 2000', { exact: true }).check();
  await saveButton(page).click();
  await expect(page.getByRole('alert')).toContainText(
    'Укажите положительную цену',
  );
  await page
    .getByLabel('Цена Жаккард 800 × 2000', { exact: true })
    .fill('15000');
  await saveButton(page).click();
  await expect(
    page.getByRole('button', { name: 'Редактировать Новая модель' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Редактировать Новая модель' })
    .click();
  await page.getByRole('switch', { name: 'Доступность' }).click();
  await saveButton(page).click();
  await expect(
    page.getByRole('button', { name: 'Редактировать Новая модель' }),
  ).toHaveCount(0);
  await page
    .getByRole('combobox', { name: 'Состояние', exact: true })
    .press('ArrowDown');
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('В архиве', { exact: true })
    .click();
  await page
    .getByRole('region', { name: 'Фильтры', exact: true })
    .getByRole('button', { name: 'Применить', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Редактировать Новая модель' })
    .click();
  await page.getByRole('switch', { name: 'Доступность' }).click();
  await saveButton(page).click();
  await expect
    .poll(
      () =>
        api.catalogue.models.find((m) => m.name === 'Новая модель')?.isActive,
    )
    .toBe(true);
});

test('mattress catalogue confirms cancellation and denies designer management', async ({
  page,
  api,
}) => {
  await page.goto('/mattresses');
  await page.getByRole('button', { name: 'Редактировать Clipper' }).click();
  await page
    .getByLabel('Название модели', { exact: true })
    .fill('Несохранённая модель');
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.getByRole('button', { name: 'Продолжить редактирование' }).click();
  await expect(page.getByLabel('Название модели', { exact: true })).toHaveValue(
    'Несохранённая модель',
  );
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page
    .getByRole('button', { name: 'Отменить изменения', exact: true })
    .click();
  expect(api.mutations).toHaveLength(0);
  api.role = 'designer';
  await page.reload();
  await expect(page).toHaveURL(/\/orders$/);
  await expect(
    page.getByRole('button', { name: 'Открыть разделы управления' }),
  ).toHaveCount(0);
  expect(api.mutations).toHaveLength(0);
});

test('mattress catalogue is separate from factory settings and keeps the former address usable', async ({
  page,
}) => {
  await page.goto('/app-settings');
  await expect(
    page.getByRole('heading', { name: 'Настройки фабрики', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Управление матрасами' }),
  ).toHaveCount(0);
  await page.goto('/app-settings/mattresses');
  await expect(page).toHaveURL(/\/mattresses$/);
  await expect(
    page.getByRole('heading', { name: 'Матрасы', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Настройки фабрики', exact: true }),
  ).not.toBeVisible();
});

test('mattress catalogue tables show all tabs and reset pagination when filtering', async ({
  page,
  api,
}, info) => {
  const model = api.catalogue.models[0];
  api.catalogue.models = Array.from({ length: 26 }, (_, index) => ({
    ...structuredClone(model),
    id: `60000000-0000-4000-8003-${String(index + 1).padStart(12, '0')}`,
    name: `Модель ${index + 1}`,
  }));
  await page.goto('/mattresses');
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText([
    'Подробности',
    'Модель',
    'Серия',
    'Описание',
    'Состояние',
    'Действия',
  ]);
  await expect(table.getByRole('row')).toHaveCount(26);
  await page.getByTitle('2', { exact: true }).click();
  await expect(
    table.getByRole('cell', { name: 'Модель 26', exact: true }),
  ).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(2);
  await page.getByLabel('Название', { exact: true }).fill('Модель 26');
  await page
    .getByRole('region', { name: 'Фильтры', exact: true })
    .getByRole('button', { name: 'Применить', exact: true })
    .click();
  await expect(
    table.getByRole('cell', { name: 'Модель 26', exact: true }),
  ).toBeVisible();
  await expect(page.getByTitle('1', { exact: true })).toHaveClass(
    /ant-pagination-item-active/,
  );
  await expect(page.getByText('Моделей: 1', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('mattress-models-table.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: 'Редактировать Модель 26', exact: true })
    .click();
  await expect(page.getByLabel('Название модели', { exact: true })).toHaveValue(
    'Модель 26',
  );
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.getByLabel('Название', { exact: true }).fill('');
  await page
    .getByRole('region', { name: 'Фильтры', exact: true })
    .getByRole('button', { name: 'Применить', exact: true })
    .click();
  for (const [tab, file, names] of [
    ['Серии', 'mattress-series-table.png', ['Optimal']],
    ['Чехлы', 'mattress-covers-table.png', ['Жаккард', 'Трикотаж']],
  ] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(table.getByRole('columnheader')).toHaveText([
      'Подробности',
      'Название',
      'Состояние',
      'Действия',
    ]);
    for (const name of names)
      await expect(
        table.getByRole('cell', { name, exact: true }),
      ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: info.outputPath(file),
      fullPage: true,
      animations: 'disabled',
    });
  }
});

test('mattress catalogue uses standard header actions, apply/reset filters and modal editing', async ({
  page,
}, info) => {
  await page.goto('/mattresses');
  const filters = page.getByRole('region', { name: 'Фильтры', exact: true });
  const add = page.getByRole('button', {
    name: 'Добавить модель',
    exact: true,
  });
  await expect(add).toBeVisible();
  expect((await add.boundingBox())!.y).toBeLessThan(
    (await filters.boundingBox())!.y,
  );
  await filters
    .getByLabel('Название', { exact: true })
    .fill('Несуществующая модель');
  await expect(
    page.getByRole('button', { name: 'Редактировать Clipper', exact: true }),
  ).toBeVisible();
  await filters.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(
    page.getByText('Записи не найдены. Измените фильтры или добавьте запись.'),
  ).toBeVisible();
  await filters.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(filters.getByLabel('Название', { exact: true })).toHaveValue('');
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Редактировать модель',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await expect
    .poll(async () => {
      const bounds = (await dialog.boundingBox())!;
      return Math.abs(
        bounds.x + bounds.width / 2 - page.viewportSize()!.width / 2,
      );
    })
    .toBeLessThan(3);
  await expect(
    dialog.getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeVisible();
  await expect(saveButton(page)).toHaveText('Сохранить изменения');
  await page.screenshot({
    path: info.outputPath('mattress-standard-modal.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.screenshot({
    path: info.outputPath('mattress-standard-filters.png'),
    fullPage: true,
    animations: 'disabled',
  });
  for (const [tab, label] of [
    ['Серии', 'Добавить серию'],
    ['Чехлы', 'Добавить чехол'],
  ] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    const button = page.getByRole('button', { name: label, exact: true });
    expect((await button.boundingBox())!.y).toBeLessThan(
      (await filters.boundingBox())!.y,
    );
    await button.click();
    const create = page.getByRole('dialog', { name: label, exact: true });
    await expect(create).toBeVisible();
    await create.getByRole('button', { name: 'Отмена', exact: true }).click();
  }
});

test('mattress catalogue details expose complete descriptions, prices and related models', async ({
  page,
  api,
}, info) => {
  api.catalogue.models[0].description =
    'Полное описание модели: независимые пружины, кокос и съёмный чехол.\nВторая строка описания сохраняется полностью.';
  await page.goto('/mattresses');
  await page
    .getByRole('button', { name: 'Показать подробности Clipper', exact: true })
    .click();
  const details = page.getByRole('region', {
    name: 'Подробная информация: Clipper',
    exact: true,
  });
  await expect(details).toBeVisible();
  await expect(
    details.getByText(api.catalogue.models[0].description, { exact: true }),
  ).toBeVisible();
  await expect(
    details.getByRole('heading', {
      name: 'Размеры, чехлы и цены',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    details
      .getByRole('table')
      .filter({
        has: page.getByRole('columnheader', {
          name: 'Размер (мм)',
          exact: true,
        }),
      })
      .getByRole('row'),
  ).toHaveCount(7);
  await expect(details).toContainText(/15\s?850,00\s?₽/);
  await expect(details).toContainText('Трикотаж');
  await expect(details).toContainText('Обновлено');
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('mattress-model-details.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: 'Скрыть подробности Clipper', exact: true })
    .click();
  for (const [tab, entry, title, file] of [
    ['Серии', 'Optimal', 'Модели серии', 'mattress-series-details.png'],
    ['Чехлы', 'Жаккард', 'Модели с этим чехлом', 'mattress-cover-details.png'],
  ] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await page
      .getByRole('button', {
        name: `Показать подробности ${entry}`,
        exact: true,
      })
      .click();
    const region = page.getByRole('region', {
      name: `Подробная информация: ${entry}`,
      exact: true,
    });
    await expect(
      region.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      region.getByRole('cell', { name: 'Clipper', exact: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: info.outputPath(file),
      fullPage: true,
      animations: 'disabled',
    });
  }
});

test('mattress catalogue price copying preserves sparse combinations and archive states', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  const [jacquard, knit] = api.catalogue.covers;
  const velour = {
    ...jacquard,
    id: 'abcdef00-abcd-4abc-8abc-abcdefabcdef',
    name: 'Велюр',
  };
  api.catalogue.covers.push(velour);
  const original = api.catalogue.models[0].variants[0];
  api.catalogue.models[0].variants = [
    {
      ...original,
      id: 'a-1',
      coverId: jacquard.id,
      lengthMm: 1900,
      unitPrice: '100.00',
      isActive: true,
    },
    {
      ...original,
      id: 'a-2',
      coverId: knit.id,
      lengthMm: 1900,
      unitPrice: '200.00',
      isActive: true,
    },
    {
      ...original,
      id: 'b-1',
      coverId: jacquard.id,
      lengthMm: 2000,
      unitPrice: '150.00',
      isActive: false,
    },
    {
      ...original,
      id: 'b-2',
      coverId: velour.id,
      lengthMm: 2000,
      unitPrice: '300.00',
      isActive: true,
    },
  ];
  await page.goto('/mattresses');
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Повторить цены первой длины' })
    .click();
  await expect(
    page.getByLabel('Цена Жаккард 800 × 2000', { exact: true }),
  ).toHaveValue('100');
  await expect(
    page.getByLabel('Доступен Жаккард 800 × 2000', { exact: true }),
  ).not.toBeChecked();
  await expect(
    page.getByLabel('Цена Велюр 800 × 2000', { exact: true }),
  ).toHaveValue('300');
  await expect(
    page.getByLabel('Доступен Велюр 800 × 2000', { exact: true }),
  ).toBeChecked();
  await expect(
    page.getByLabel('Цена Трикотаж 800 × 2000', { exact: true }),
  ).toHaveValue('');
  const path = `/api/v1/mattresses/models/${api.catalogue.models[0].id}`;
  api.fail('PATCH', path, { status: 413, message: 'Payload too large' });
  await saveButton(page).click();
  await expect(page.getByRole('alert')).toContainText(
    'Данные каталога слишком велики.',
  );
  await expect(page.getByRole('alert')).not.toContainText('Файл');
  api.recover('PATCH', path);
  await saveButton(page).click();
  await expect(page.getByText('Каталог матрасов сохранён.')).toBeVisible();
  const variants = api.catalogue.models[0].variants;
  expect(variants).toHaveLength(4);
  expect(
    variants.find((v) => v.lengthMm === 2000 && v.coverId === jacquard.id),
  ).toMatchObject({ unitPrice: '100.00', isActive: false });
  expect(
    variants.find((v) => v.lengthMm === 2000 && v.coverId === velour.id),
  ).toMatchObject({ unitPrice: '300.00', isActive: true });
  expect(
    variants.some((v) => v.lengthMm === 2000 && v.coverId === knit.id),
  ).toBe(false);
});

test('mattress catalogue retains its complete draft after a failed reconnect refresh', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/mattresses');
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Редактировать модель',
    exact: true,
  });
  await dialog
    .getByLabel('Описание модели', { exact: true })
    .fill('Черновик после восстановления связи');
  await page
    .getByLabel('Цена Жаккард 800 × 1900', { exact: true })
    .fill('46000');
  await page
    .getByLabel('Доступен Трикотаж 800 × 2000', { exact: true })
    .uncheck();
  await page.getByLabel('Новая ширина (мм)', { exact: true }).fill('900');
  await page
    .getByRole('button', { name: 'Добавить размеры', exact: true })
    .click();
  await page
    .getByLabel('Цена Жаккард 900 × 2000', { exact: true })
    .fill('25000');
  await page.getByLabel('Доступен Жаккард 900 × 2000', { exact: true }).check();
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  api.fail('GET', '/api/v1/mattresses', {
    status: 503,
    message: 'Unavailable',
  });
  const failure = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/mattresses?') &&
      response.status() === 503,
  );
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await failure;
  await expect(dialog.getByRole('alert')).toContainText(
    'Введённые данные сохранены.',
  );
  const assertDraft = async () => {
    await expect(
      dialog.getByLabel('Описание модели', { exact: true }),
    ).toHaveValue('Черновик после восстановления связи');
    await expect(
      page.getByLabel('Цена Жаккард 800 × 1900', { exact: true }),
    ).toHaveValue('46.000');
    await expect(
      page.getByLabel('Доступен Трикотаж 800 × 2000', { exact: true }),
    ).not.toBeChecked();
    await expect(
      page.getByLabel('Цена Жаккард 900 × 2000', { exact: true }),
    ).toHaveValue('25.000');
    await expect(
      page.getByLabel('Доступен Жаккард 900 × 2000', { exact: true }),
    ).toBeChecked();
  };
  await assertDraft();
  await dialog
    .getByRole('button', { name: 'Повторить обновление каталога', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await assertDraft();
  await dialog
    .getByLabel('Описание модели', { exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath('mattress-refresh-draft.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/mattresses');
  await dialog
    .getByRole('button', { name: 'Повторить обновление каталога', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await assertDraft();
  await saveButton(page).click();
  await expect(page.getByText('Каталог матрасов сохранён.')).toBeVisible();
  expect(api.catalogue.models[0].description).toBe(
    'Черновик после восстановления связи',
  );
});

test('mattress catalogue guards Back and Forward while preserving cancelled drafts', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/orders');
  await page
    .getByRole('button', { name: 'Открыть разделы управления' })
    .click();
  await page.getByRole('link', { name: 'Матрасы', exact: true }).click();
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  await page
    .getByLabel('Описание модели', { exact: true })
    .fill('Черновик истории');
  await page
    .getByLabel('Цена Жаккард 800 × 1900', { exact: true })
    .fill('46000');
  const confirmation = page.getByRole('dialog', {
    name: 'Отменить несохранённые изменения?',
    exact: true,
  });
  await page.goBack();
  await expect(confirmation).toBeVisible();
  await page.screenshot({
    path: info.outputPath('mattress-history-confirmation.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await confirmation
    .getByRole('button', { name: 'Продолжить редактирование', exact: true })
    .click();
  await expect(confirmation).toHaveCount(0);
  await expect(page).toHaveURL(/\/mattresses$/);
  await expect(page.getByLabel('Описание модели', { exact: true })).toHaveValue(
    'Черновик истории',
  );
  await expect(
    page.getByLabel('Цена Жаккард 800 × 1900', { exact: true }),
  ).toHaveValue('46.000');
  await page.goBack();
  await confirmation
    .getByRole('button', { name: 'Отменить изменения', exact: true })
    .click();
  await expect(page).toHaveURL(/\/orders(?:\?|$)/);
  await page.goForward();
  await expect(page).toHaveURL(/\/mattresses$/);
  await page.getByRole('link', { name: 'Клиенты', exact: true }).click();
  await expect(page).toHaveURL(/\/clients(?:\?|$)/);
  await page.goBack();
  await expect(page).toHaveURL(/\/mattresses$/);
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  await page
    .getByLabel('Описание модели', { exact: true })
    .fill('Черновик перехода вперёд');
  await page.goForward();
  await confirmation
    .getByRole('button', { name: 'Продолжить редактирование', exact: true })
    .click();
  await expect(confirmation).toHaveCount(0);
  await expect(page.getByLabel('Описание модели', { exact: true })).toHaveValue(
    'Черновик перехода вперёд',
  );
  await page.goForward();
  await confirmation
    .getByRole('button', { name: 'Отменить изменения', exact: true })
    .click();
  await expect(page).toHaveURL(/\/clients(?:\?|$)/);
  await expect(
    page.getByRole('heading', { name: 'Клиенты', exact: true }),
  ).toBeVisible();
  await expect(confirmation).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/mattresses$/);
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  await page.goBack();
  await expect(page).toHaveURL(/\/orders(?:\?|$)/);
  await expect(confirmation).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/\/mattresses$/);
  await page
    .getByRole('button', { name: 'Редактировать Clipper', exact: true })
    .click();
  await page
    .getByLabel('Описание модели', { exact: true })
    .fill('Сохранённые изменения');
  await saveButton(page).click();
  await expect(page.getByText('Каталог матрасов сохранён.')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/orders(?:\?|$)/);
  await expect(confirmation).toHaveCount(0);
});
