import { test, expect } from './fixtures';

const labels = [
  'Юридическое наименование продавца',
  'ФИО генерального директора',
  'Процент предоплаты',
  'Процент предоплаты при рассрочке',
  'Процент стоимости сборки',
  'Процент стоимости подъёма',
  'Максимальная сумма рассрочки',
];

test('factory settings save decimal percentages and persist after reload', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  api.settings.prepaymentPercent = null;
  api.settings.installmentPrepaymentPercent = null;
  api.settings.assemblyPercent = null;
  await page.goto('/app-settings');
  await expect(
    page.getByRole('heading', { name: 'Настройки фабрики' }),
  ).toBeVisible();
  await expect(page.getByLabel(labels[0], { exact: true })).toHaveValue(
    'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»',
  );
  await expect(page.getByLabel(labels[1], { exact: true })).toHaveValue(
    'ФИО РУКОВОДИТЕЛЯ',
  );
  await expect(page.getByLabel(labels[2], { exact: true })).toHaveValue('');
  await expect(page.getByLabel(labels[5], { exact: true })).toHaveValue('1,00');
  await expect(page.getByLabel(labels[6], { exact: true })).toHaveValue('0');
  await expect(page.getByLabel(labels[0], { exact: true })).toHaveAttribute(
    'placeholder',
    'Например, ООО «Мебельная фабрика»',
  );
  await expect(page.getByLabel(labels[2], { exact: true })).toHaveAttribute(
    'placeholder',
    'Например, 70',
  );
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Укажите процент.', { exact: true })).toHaveCount(
    3,
  );
  expect(api.mutations).toHaveLength(0);
  await page.getByLabel(labels[0], { exact: true }).fill('ООО «Новая мебель»');
  await page
    .getByLabel(labels[1], { exact: true })
    .fill('Иванов Иван Иванович');
  for (const invalid of ['-1', '100,01', '10,123', 'abc', '1e2']) {
    await page.getByLabel(labels[2], { exact: true }).fill(invalid);
    await page.getByRole('button', { name: 'Сохранить настройки' }).click();
    await expect(
      page.getByText(
        'Введите процент от 0 до 100, не более двух знаков после запятой.',
      ),
    ).toBeVisible();
    expect(api.mutations).toHaveLength(0);
  }
  for (const [index, value] of ['70,25', '50', '8,75', '1,5'].entries())
    await page.getByLabel(labels[index + 2], { exact: true }).fill(value);
  await page.getByLabel(labels[6], { exact: true }).fill('300000');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Настройки фабрики сохранены.')).toBeVisible();
  expect(api.mutations[0].body).toEqual({
    sellerLegalName: 'ООО «Новая мебель»',
    sellerDirectorName: 'Иванов Иван Иванович',
    prepaymentPercent: '70.25',
    installmentPrepaymentPercent: '50',
    assemblyPercent: '8.75',
    liftingPercent: '1.5',
    installmentMaxValue: '300000',
    version: 0,
  });
  await page.reload();
  await expect(page.getByLabel(labels[0], { exact: true })).toHaveValue(
    'ООО «Новая мебель»',
  );
  await expect(page.getByLabel(labels[1], { exact: true })).toHaveValue(
    'Иванов Иван Иванович',
  );
  for (const [index, value] of ['70,25', '50,00', '8,75', '1,50'].entries())
    await expect(
      page.getByLabel(labels[index + 2], { exact: true }),
    ).toHaveValue(value);
  await expect(page.getByLabel(labels[6], { exact: true })).toHaveValue(
    '300.000',
  );
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('factory-settings.png'),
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
  test(`factory settings page is inaccessible but values can be read by ${role}`, async ({
    page,
    api,
  }) => {
    api.role = role;
    api.settings.prepaymentPercent = '70.25';
    api.settings.installmentPrepaymentPercent = '50.00';
    api.settings.assemblyPercent = '8.75';
    api.settings.liftingPercent = '1.00';
    api.settings.installmentMaxValue = '300000.00';
    await page.goto('/app-settings');
    await expect(page).toHaveURL(/\/orders$/);
    await expect(
      page.getByRole('link', { name: 'Настройки фабрики' }),
    ).toHaveCount(0);
    expect(api.settingsReads).toBe(0);
    const values = await page.evaluate(async () => {
      const responses = await Promise.all(
        [
          '/api/v1/factory-settings',
          '/api/v1/factory-settings/assembly-percent',
          '/api/v1/factory-settings/lifting-percent',
        ].map(async (path) => {
          const response = await fetch(path);
          return { status: response.status, body: await response.json() };
        }),
      );
      return responses;
    });
    expect(values).toEqual([
      { status: 200, body: api.settings },
      { status: 200, body: { assemblyPercent: '8.75' } },
      { status: 200, body: { liftingPercent: '1.00' } },
    ]);
    expect(api.mutations).toHaveLength(0);
  });
}

test('factory settings translate load/save errors and preserve draft for retry', async ({
  page,
  api,
}) => {
  api.allowMutations = true;
  api.fail('GET', '/api/v1/factory-settings', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto('/app-settings');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  await expect(page.getByText('Database unavailable.')).toHaveCount(0);
  api.recover('GET', '/api/v1/factory-settings');
  await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  for (const [index, value] of ['0', '100', '5,25', '1'].entries())
    await page.getByLabel(labels[index + 2], { exact: true }).fill(value);
  await page.getByLabel(labels[6], { exact: true }).fill('300000');
  for (const failure of [
    'network',
    { status: 400, message: 'Invalid input.' },
    { status: 403, message: 'You do not have access to this resource.' },
    { status: 500, message: 'Database unavailable.' },
  ] as const) {
    api.fail('PATCH', '/api/v1/factory-settings', failure);
    await page.getByRole('button', { name: 'Сохранить настройки' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByLabel(labels[4], { exact: true })).toHaveValue(
      '5,25',
    );
    await expect(
      page.getByText(
        /Invalid input|Database unavailable|You do not have access/,
      ),
    ).toHaveCount(0);
  }
  api.recover('PATCH', '/api/v1/factory-settings');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Настройки фабрики сохранены.')).toBeVisible();
  expect(api.settings.prepaymentPercent).toBe('0.00');
  expect(api.settings.installmentPrepaymentPercent).toBe('100.00');
});

test('factory settings require reload after another admin changes them', async ({
  page,
  api,
}, info) => {
  api.allowMutations = true;
  await page.goto('/app-settings');
  for (const [index, value] of ['70', '50', '8', '1'].entries())
    await page.getByLabel(labels[index + 2], { exact: true }).fill(value);
  await page.getByLabel(labels[6], { exact: true }).fill('300000');
  api.settings = {
    ...api.settings,
    version: 1,
    prepaymentPercent: '75.00',
    installmentPrepaymentPercent: '55.00',
    assemblyPercent: '9.00',
    liftingPercent: '1.00',
    installmentMaxValue: '250000.00',
  };
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Настройки уже изменены другим администратором.',
  );
  expect((await page.getByRole('alert').boundingBox())!.height).toBeLessThan(
    300,
  );
  await expect(page.getByLabel(labels[2], { exact: true })).toHaveValue('70');
  await expect(
    page.getByRole('button', { name: 'Сохранить настройки' }),
  ).toBeDisabled();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('factory-settings-conflict.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: 'Загрузить актуальные настройки' })
    .click();
  await expect(page.getByLabel(labels[2], { exact: true })).toHaveValue(
    '75,00',
  );
  await page.getByLabel(labels[4], { exact: true }).fill('9,25');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Настройки фабрики сохранены.')).toBeVisible();
  expect(api.mutations[0].body?.version).toBe(1);
});
