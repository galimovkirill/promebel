import { expect, fixtureOrder, fixtureShowroom, test } from './fixtures';
import type { Role } from '../../apps/frontend/src/api/types';

test('statistics shows order and payment metrics with accessible details', async ({
  page,
  api,
}, testInfo) => {
  await page.goto('/statistics?dateFrom=2026-10-01&dateTo=2026-10-21');
  await expect(
    page.getByRole('heading', { name: 'Статистика', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('131 251,74 ₽').first()).toBeVisible();
  await expect(page.getByText('За всё время', { exact: true })).toHaveCount(0);
  await expect(page.getByText('QR-код', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Чистые поступления по сотруднику, принявшему оплату', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('img', {
      name: 'График суммы заказов и чистых поступлений за выбранный период',
    }),
  ).toBeVisible();

  const trendPoint = page.getByRole('button', {
    name: /09\.10\.2026\. Сумма заказов: 131[\s\u00a0]251,74 ₽/,
  });
  await trendPoint.hover();
  await expect(page.getByRole('tooltip')).toContainText('09.10.2026');
  await expect(page.getByRole('tooltip')).toContainText('131 251,74 ₽');
  await expect(page.getByRole('tooltip')).toContainText('62 500,25 ₽');
  await page.screenshot({
    path: testInfo.outputPath('statistics-trend-tooltip.png'),
    fullPage: true,
    animations: 'disabled',
  });

  await page.getByRole('button', { name: 'Показать таблицу' }).click();
  await expect(
    page.getByRole('columnheader', { name: 'Чистые поступления' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', {
      name: `${fixtureShowroom.name} (${fixtureShowroom.code})`,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: fixtureOrder.number }),
  ).toBeVisible();
  expect(api.statisticsQueries.at(-1)).toContain('dateFrom=2026-10-01');
  expect(api.statisticsQueries.at(-1)).toContain('dateTo=2026-10-21');
  await page.screenshot({
    path: testInfo.outputPath('statistics.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('statistics applies filters and keeps them in the URL', async ({
  page,
  api,
}) => {
  await page.goto('/statistics?dateFrom=2026-10-01&dateTo=2026-10-21');
  await page.getByRole('combobox', { name: 'Салон', exact: true }).click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: fixtureShowroom.name })
    .click();
  await page
    .getByRole('combobox', { name: 'Тип клиента', exact: true })
    .click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: 'Физические лица' })
    .click();
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page).toHaveURL(new RegExp(`showroomId=${fixtureShowroom.id}`));
  await expect(page).toHaveURL(/customerType=individual/);
  await expect
    .poll(() => api.statisticsQueries.at(-1))
    .toContain(`showroomId=${fixtureShowroom.id}`);
});

test('statistics supports an empty period for all-time data', async ({
  page,
  api,
}, testInfo) => {
  await page.goto('/statistics?dateFrom=2026-10-01&dateTo=2026-10-21');

  await expect(page.getByRole('button', { name: 'Сегодня' })).toBeVisible();
  await page.getByRole('button', { name: '7 дней' }).click();
  await expect(page).toHaveURL(/dateFrom=\d{4}-\d{2}-\d{2}/);
  const quickPeriodUrl = new URL(page.url());
  const quickPeriodFrom = quickPeriodUrl.searchParams.get('dateFrom');
  const quickPeriodTo = quickPeriodUrl.searchParams.get('dateTo');
  expect(quickPeriodFrom).not.toBeNull();
  expect(quickPeriodTo).not.toBeNull();
  expect(
    (Date.parse(quickPeriodTo!) - Date.parse(quickPeriodFrom!)) / 86_400_000,
  ).toBe(6);
  await page.locator('.ant-picker-clear').click();
  await page.getByRole('button', { name: 'Применить' }).click();

  await expect(page).toHaveURL(/\/statistics$/);
  await expect
    .poll(() => api.statisticsQueries.at(-1))
    .not.toContain('dateFrom=');
  expect(api.statisticsQueries.at(-1)).not.toContain('dateTo=');
  await page.screenshot({
    path: testInfo.outputPath('statistics-all-time.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of ['admin', 'designer'] as Role[]) {
  test(`${role} can open statistics`, async ({ page, api }) => {
    api.role = role;
    await page.goto('/statistics?dateFrom=2026-10-01&dateTo=2026-10-21');
    await expect(
      page.getByRole('link', { name: 'Статистика', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Статистика', exact: true }),
    ).toBeVisible();
  });
}

test('designer statistics is always limited to the current user', async ({
  page,
  api,
}, testInfo) => {
  api.role = 'designer';
  await page.goto(
    '/statistics?dateFrom=2026-10-01&dateTo=2026-10-21&createdById=999',
  );

  await expect(page).toHaveURL(/createdById=1/);
  const creator = page.getByRole('combobox', {
    name: 'Создатель заказа',
    exact: true,
  });
  await expect(creator).toBeDisabled();
  await expect(
    creator.locator(
      'xpath=../../span[contains(@class, "ant-select-selection-item")]',
    ),
  ).toHaveText('Тестовый сотрудник');
  await expect
    .poll(() => api.statisticsQueries.at(-1))
    .toContain('createdById=1');

  await page.getByRole('button', { name: 'Сбросить' }).click();
  await expect(page).toHaveURL(/createdById=1/);
  await page.screenshot({
    path: testInfo.outputPath('statistics-designer.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of [
  'technologist',
  'senior_technologist',
  'claims_manager',
] as Role[]) {
  test(`${role} cannot open statistics`, async ({ page, api }) => {
    api.role = role;
    await page.goto('/statistics');
    await expect(page).toHaveURL(/\/orders$/);
    await expect(
      page.getByRole('link', { name: 'Статистика', exact: true }),
    ).toHaveCount(0);
  });
}

test('statistics translates loading failure and retries', async ({
  page,
  api,
}) => {
  api.fail('GET', '/api/v1/statistics', 'network');
  await page.goto('/statistics?dateFrom=2026-10-01&dateTo=2026-10-21');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить статистику',
  );
  api.recover('GET', '/api/v1/statistics');
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByText('Заказы за период')).toBeVisible();
});
