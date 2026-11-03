import { test, expect } from './fixtures';

test('designer reviews personal sales statistics on desktop and mobile', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  await page.goto('/my-statistics?dateFrom=2026-10-01&dateTo=2026-10-31');

  await expect(
    page.getByRole('heading', { name: 'Моя статистика' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Моя статистика' }),
  ).toBeVisible();
  await expect(page.getByText('Оформлено заказов')).toBeVisible();
  await expect(page.getByText('3', { exact: true })).toBeVisible();
  await expect(page.getByText(/356\s251,74\s₽/)).toBeVisible();
  await expect(page.getByText(/118\s750,58\s₽/)).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Сумма оформленных заказов по дням',
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Каждый столбец показывает текущую стоимость всех договоров в заказах, оформленных за день.',
      { exact: false },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('group', {
      name: 'График суммы оформленных заказов по дням',
    }),
  ).toBeVisible();
  expect(api.statisticsQueries).toEqual([
    'dateFrom=2026-10-01&dateTo=2026-10-31',
  ]);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('my-statistics.png'),
    fullPage: true,
    animations: 'disabled',
  });
  const dailyBars = page.locator('.recharts-bar-rectangle');
  await expect(dailyBars).toHaveCount(2);
  await dailyBars.first().hover();
  const chartTooltip = page.getByRole('tooltip');
  await expect(chartTooltip).toBeVisible();
  await expect(chartTooltip).toContainText('9 октября 2026');
  await expect(chartTooltip).toContainText(/Сумма заказов: 131\s251,74\s₽/);
  await expect(chartTooltip).toContainText('Оформлено заказов: 1');
  await page.screenshot({
    path: info.outputPath('my-statistics-tooltip.png'),
    fullPage: true,
    animations: 'disabled',
  });

  const expectedPreviousMonth = await page.evaluate(() => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Moscow',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((item) => item.type === type)?.value ?? '';
    const first = new Date(
      Date.UTC(Number(part('year')), Number(part('month')) - 2, 1),
    );
    const last = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    );
    return {
      dateFrom: first.toISOString().slice(0, 10),
      dateTo: last.toISOString().slice(0, 10),
    };
  });
  await page.getByRole('button', { name: 'Прошлый месяц' }).click();
  await expect
    .poll(() => api.statisticsQueries.at(-1))
    .toBe(new URLSearchParams(expectedPreviousMonth).toString());
  await expect(page).toHaveURL(
    new RegExp(
      `dateFrom=${expectedPreviousMonth.dateFrom}&dateTo=${expectedPreviousMonth.dateTo}`,
    ),
  );
});

test('year statistics are grouped by month without horizontal scrolling', async ({
  page,
  api,
}, info) => {
  api.role = 'designer';
  api.statistics = {
    period: { dateFrom: '2026-01-01', dateTo: '2026-12-31' },
    summary: {
      orderCount: 12,
      salesAmount: '1200000.00',
      averageOrderAmount: '100000.00',
      productAmount: '1200000.00',
      serviceAmount: '0.00',
    },
    daily: Array.from({ length: 365 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 0, index + 1))
        .toISOString()
        .slice(0, 10);
      const hasOrder = date.endsWith('-01');
      return {
        date,
        orderCount: hasOrder ? 1 : 0,
        salesAmount: hasOrder ? '100000.00' : '0.00',
      };
    }),
  };
  await page.goto('/my-statistics?dateFrom=2026-01-01&dateTo=2026-12-31');

  await expect(
    page.getByRole('heading', {
      name: 'Сумма оформленных заказов по месяцам',
    }),
  ).toBeVisible();
  const chart = page.getByRole('group', {
    name: 'График суммы оформленных заказов по месяцам',
  });
  await expect(chart.locator('.recharts-bar-rectangle')).toHaveCount(12);
  await expect
    .poll(() =>
      page
        .locator('.statistics-recharts')
        .evaluate(
          (element) =>
            element.scrollWidth <= element.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
    )
    .toBe(true);
  await chart.locator('.recharts-bar-rectangle').nth(9).hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(/Сумма заказов: 100\s000,00\s₽/);
  await expect(tooltip).toContainText('Оформлено заказов: 1');
  await page.screenshot({
    path: info.outputPath('my-statistics-year.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

for (const role of [
  'admin',
  'technologist',
  'senior_technologist',
  'claims_manager',
] as const) {
  test(`personal statistics are inaccessible to ${role}`, async ({
    page,
    api,
  }) => {
    api.role = role;
    await page.goto('/my-statistics');
    await expect(page).toHaveURL(/\/orders$/);
    await expect(
      page.getByRole('link', { name: 'Моя статистика' }),
    ).toHaveCount(0);
    const status = await page.evaluate(async () =>
      fetch('/api/v1/statistics/me?dateFrom=2026-10-01&dateTo=2026-10-31').then(
        (response) => response.status,
      ),
    );
    expect(status).toBe(403);
    expect(api.statisticsQueries).toHaveLength(0);
  });
}

test('personal statistics translate loading errors and show an empty period', async ({
  page,
  api,
}) => {
  api.role = 'designer';
  api.fail('GET', '/api/v1/statistics/me', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto('/my-statistics?dateFrom=2026-09-01&dateTo=2026-09-30');
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось выполнить запрос.',
  );
  await expect(page.getByText('Database unavailable.')).toHaveCount(0);

  api.recover('GET', '/api/v1/statistics/me');
  api.statistics = {
    period: { dateFrom: '2026-09-01', dateTo: '2026-09-30' },
    summary: {
      orderCount: 0,
      salesAmount: '0.00',
      averageOrderAmount: '0.00',
      productAmount: '0.00',
      serviceAmount: '0.00',
    },
    daily: [],
  };
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByText('За выбранный период заказов нет')).toBeVisible();
});
