import { readFile } from 'node:fs/promises';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { test, expect, fixtureShowroom } from './fixtures';
import { analyticsFinanceResponse } from './analytics-payment-fixtures';
import type { CompanyPayments } from '../../apps/frontend/src/api/types';

const period = 'dateFrom=2026-10-01&dateTo=2026-10-31&comparison=previous';

test('company analytics foundation preserves filters without supplementary blocks', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByRole('heading', { name: 'Аналитика', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Открыть разделы управления' }),
  ).toHaveClass(/active/);
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await expect(page.locator('.analytics-scope .ant-tag')).toHaveCount(0);
  await expect(page.locator('.analytics-heading')).not.toContainText(
    'Санкт-Петербург',
  );
  await expect(page.locator('.analytics-heading')).not.toContainText(
    'Обновлено:',
  );
  await expect(
    page.getByRole('button', { name: 'Обновить данные', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Сравнение: 31.08.2026 — 30.09.2026'),
  ).toBeVisible();
  await expect(
    page.getByText('Сумма оформленных заказов', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Разделы аналитики' }),
  ).toHaveText('ОбзорСотрудникиРассрочкиКлиенты и состав');
  await expect(page.getByText('Полнота данных', { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByText('Как считаем и какие данные доступны', { exact: true }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('analytics-foundation.png'),
    fullPage: true,
    animations: 'disabled',
  });

  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  if (info.project.name === 'mobile')
    await expect(
      page.getByRole('button', { name: 'Закрыть фильтры', exact: true }),
    ).toBeVisible();
  await page.getByRole('combobox', { name: 'Салоны', exact: true }).click();
  await expect(
    page
      .locator('.ant-select-dropdown:visible')
      .getByText('Без салона', { exact: true }),
  ).toHaveCount(0);
  await page.locator('.ant-select-dropdown:visible').getByText(/Архив/).click();
  await page
    .getByRole('combobox', { name: 'Салоны', exact: true })
    .press('Escape');
  await page
    .getByRole('combobox', { name: 'Создатели заказов', exact: true })
    .click();
  await page
    .locator('.ant-select-dropdown:visible')
    .getByText('Иванова А. С.', { exact: true })
    .click();
  await page
    .getByRole('combobox', { name: 'Создатели заказов', exact: true })
    .press('Escape');
  await page
    .getByRole('combobox', { name: 'Сравнение', exact: true })
    .press('ArrowDown');
  await expect(
    page.locator(
      '.ant-select-dropdown:has(#analytics-filters_comparison_list)',
    ),
  ).not.toHaveClass(/ant-slide-up-(enter|appear|leave)/);
  await page
    .locator('.ant-select-dropdown:has(#analytics-filters_comparison_list)')
    .getByText('Без сравнения', { exact: true })
    .click();
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Без сравнения' }),
  ).toBeVisible();
  if (info.project.name === 'mobile')
    await page.getByText('Фильтры аналитики', { exact: true }).click();
  else
    await page.getByRole('heading', { name: 'Аналитика', exact: true }).click();
  expect(api.analyticsQueries).toHaveLength(1);
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Без сравнения' }),
  ).toBeVisible();
  await page.locator('form').screenshot({
    path: info.outputPath('analytics-filter-draft.png'),
    animations: 'disabled',
  });
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Без сравнения' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .toContain('comparison=none');
  expect(api.analyticsQueries.at(-1)).toContain(
    'showroomIds=10000000-0000-4000-8000-000000000002',
  );
  expect(api.analyticsQueries.at(-1)).not.toContain('unassigned');
  expect(api.analyticsQueries.at(-1)).toContain('creatorIds=2');
  await expect(
    page
      .locator('.analytics-scope')
      .getByText('Без сравнения', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('analytics-applied.png'),
    fullPage: true,
    animations: 'disabled',
  });
  const appliedUrl = page.url();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  expect(page.url()).toBe(appliedUrl);
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Иванова А. С.' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .not.toContain('showroomIds=');
  await page.goBack();
  await expect(page).toHaveURL(appliedUrl);
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
});

test('company analytics rejects invalid URLs and keeps changes unapplied until submitted', async ({
  page,
  api,
}, info) => {
  await page.goto('/analytics?dateFrom=2026-02-30&dateTo=2026-03-02');
  await expect(page.getByRole('alert')).toContainText(
    'Проверьте фильтры в адресе страницы',
  );
  expect(api.analyticsQueries).toHaveLength(0);
  await page.goto(`/analytics?${period}&showroomIds=unassigned`);
  await expect(page.getByRole('alert')).toContainText(
    'Проверьте выбранные салоны и создателей заказов.',
  );
  expect(api.analyticsQueries).toHaveLength(0);
  await page
    .getByRole('button', { name: 'Сбросить фильтры', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  const previousCalls = api.analyticsQueries.length;
  await page
    .getByRole('combobox', { name: 'Сравнение', exact: true })
    .press('ArrowDown');
  await expect(
    page.locator(
      '.ant-select-dropdown:has(#analytics-filters_comparison_list)',
    ),
  ).not.toHaveClass(/ant-slide-up-(enter|appear|leave)/);
  await page
    .locator('.ant-select-dropdown:has(#analytics-filters_comparison_list)')
    .getByText('Без сравнения', { exact: true })
    .click();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Предыдущий равный период' }),
  ).toBeVisible();
  expect(api.analyticsQueries).toHaveLength(previousCalls);
  await page
    .getByRole('button', { name: 'Прошлый месяц', exact: true })
    .click();
  expect(api.analyticsQueries).toHaveLength(previousCalls);
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect.poll(() => api.analyticsQueries.length).toBe(previousCalls + 1);
  const month = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  const parts = month.split('-');
  const first = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 2, 1));
  expect(api.analyticsQueries.at(-1)).toContain(
    `dateFrom=${first.toISOString().slice(0, 10)}`,
  );
});

test('company analytics shows loading, translated errors, retry and empty data', async ({
  page,
  api,
}, info) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/statistics/company/overview?**', async (route) => {
    await gate;
    await route.fallback();
  });
  api.fail('GET', '/api/v1/statistics/company/overview', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByLabel('Загрузка данных аналитики', { exact: true }),
  ).toBeVisible();
  release();
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить данные аналитики',
  );
  await expect(page.getByText('Database unavailable.')).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('analytics-error.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/statistics/company/overview');
  api.analyticsOverview.summary.orderCount = 0;
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(
    page.getByText('Нет заказов за выбранный период', { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('analytics-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
  api.fail('GET', '/api/v1/statistics/company/overview', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.evaluate(() => {
    for (const state of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: state,
      });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    }
    Reflect.deleteProperty(document, 'visibilityState');
  });
  await expect(page.getByRole('alert')).toContainText(
    'Показаны ранее загруженные данные',
  );
  await expect(
    page.getByText('Нет заказов за выбранный период', { exact: true }),
  ).toBeVisible();
});

test('company analytics denies designer navigation and direct routes', async ({
  page,
  api,
}) => {
  api.role = 'designer';
  await page.goto(`/analytics?${period}&showroomIds=${fixtureShowroom.id}`);
  await expect(page).toHaveURL(/\/orders$/);
  await expect(
    page.getByRole('link', { name: 'Аналитика', exact: true }),
  ).toHaveCount(0);
  expect(api.analyticsQueries).toHaveLength(0);
});

test('company analytics custom date calendar fits the viewport and applies the selected range', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  await page
    .getByRole('textbox', { name: 'Период аналитики', exact: true })
    .first()
    .click();
  const popup = page.locator('.analytics-date-popup:visible');
  await expect(popup).toBeVisible();
  await expect
    .poll(() =>
      popup.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth;
      }),
    )
    .toBe(true);
  await popup.screenshot({
    path: info.outputPath('analytics-date-calendar.png'),
    animations: 'disabled',
  });
  const before = api.analyticsQueries.length;
  await popup.locator('td[title="2026-10-10"]').click();
  await popup.locator('td[title="2026-10-20"]').click();
  await expect(popup).not.toBeVisible();
  await expect(
    page.locator('.analytics-presets [aria-pressed="true"]'),
  ).toHaveCount(0);
  expect(api.analyticsQueries).toHaveLength(before);
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .toContain('dateFrom=2026-10-10&dateTo=2026-10-20');
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  const dates = page.getByRole('textbox', {
    name: 'Период аналитики',
    exact: true,
  });
  await expect(dates.first()).toHaveValue('10.10.2026');
  await expect(dates.last()).toHaveValue('20.10.2026');
});

test('company analytics date presets show the selected draft and restore it after apply or reset', async ({
  page,
  api,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-11-05T09:00:00Z'));
  await page.goto('/analytics');
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  const openFilters = async () => {
    if (info.project.name === 'mobile')
      await page.getByRole('button', { name: /^Фильтры/ }).click();
  };
  await openFilters();
  const month = page.getByRole('button', { name: 'Этот месяц', exact: true });
  const previous = page.getByRole('button', {
    name: 'Прошлый месяц',
    exact: true,
  });
  const quarter = page.getByRole('button', { name: 'Квартал', exact: true });
  const year = page.getByRole('button', { name: 'Год', exact: true });
  const selected = page.locator('.analytics-presets [aria-pressed="true"]');
  await expect(month).toHaveAttribute('aria-pressed', 'true');
  const requestsBeforeDraft = api.analyticsQueries.length;
  for (const button of [previous, quarter, year, previous]) {
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(selected).toHaveCount(1);
  }
  expect(api.analyticsQueries).toHaveLength(requestsBeforeDraft);
  await page.locator('form').screenshot({
    path: info.outputPath('analytics-selected-preset.png'),
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .toContain('dateFrom=2026-10-01&dateTo=2026-10-31');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await openFilters();
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await openFilters();
  await expect(month).toHaveAttribute('aria-pressed', 'true');
  await expect(selected).toHaveCount(1);

  // January month-to-date, quarter-to-date and year-to-date have identical dates.
  await page.clock.setFixedTime(new Date('2027-01-05T09:00:00Z'));
  for (const button of [quarter, year, month]) {
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(selected).toHaveCount(1);
  }
});

test('company analytics all-time preset preserves drafts, tabs, details, exports and reset', async ({
  page,
  api,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-11-05T09:00:00Z'));
  api.analytics.scope.period = { dateFrom: '2024-01-01', dateTo: '2026-11-05' };
  await page.goto('/analytics');
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  const openFilters = async () => {
    if (info.project.name === 'mobile')
      await page.getByRole('button', { name: /^Фильтры/ }).click();
  };
  await openFilters();
  const allTime = page.getByRole('button', {
    name: 'За все время',
    exact: true,
  });
  const before = api.analyticsQueries.length;
  await allTime.click();
  await expect(allTime).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('textbox', { name: 'Период аналитики', exact: true }),
  ).toHaveValue('За все время');
  await expect(
    page.getByRole('combobox', { name: 'Сравнение', exact: true }),
  ).toBeDisabled();
  expect(api.analyticsQueries).toHaveLength(before);
  await page.locator('form').screenshot({
    path: info.outputPath('analytics-all-time-filter.png'),
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .toBe('allTime=true&comparison=none');
  await expect(page.locator('.analytics-scope')).toHaveText('Без сравнения');
  await page
    .locator('.analytics-trend')
    .first()
    .screenshot({
      path: info.outputPath('analytics-all-time-chart.png'),
      animations: 'disabled',
    });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await openFilters();
  await expect(allTime).toHaveAttribute('aria-pressed', 'true');
  if (info.project.name === 'mobile')
    await page
      .getByRole('button', { name: 'Закрыть фильтры', exact: true })
      .click();
  await page
    .getByRole('button', { name: /^Сумма оформленных заказов/ })
    .click();
  await expect
    .poll(() => api.analyticsDetailsQueries.at(-1))
    .toContain('allTime=true');
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Экспорт списка заказов CSV' })
    .click();
  await download;
  expect(api.analyticsCsvQueries.at(-1)).toContain(
    'allTime=true&comparison=none',
  );
  await page
    .getByRole('button', { name: 'Закрыть подробности', exact: true })
    .click();
  const firstBar = page.getByRole('button', { name: /^Заказы за/ }).first();
  await firstBar.focus();
  await expect(page.locator('.analytics-bar-focus:visible')).toContainText(
    '01.01.2024',
  );
  await firstBar.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect
    .poll(() => api.analyticsDetailsQueries.at(-1))
    .toContain('dateFrom=2024-01-01&dateTo=2024-01-31&comparison=none');
  expect(api.analyticsDetailsQueries.at(-1)).not.toContain('allTime');
  await page
    .getByRole('button', { name: 'Закрыть подробности', exact: true })
    .click();
  for (const [name, queries] of [
    ['Сотрудники', api.analyticsTeamQueries],
    ['Рассрочки', api.analyticsPaymentsQueries],
    ['Клиенты и состав', api.analyticsCompositionQueries],
  ] as const) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect
      .poll(() => queries.at(-1))
      .toBe('allTime=true&comparison=none');
  }
  await expect(page.getByText(/Повторные — покупали до/)).toContainText(
    '01.01.2024',
  );
  await openFilters();
  await expect(allTime).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Этот месяц', exact: true }).click();
  await expect(
    page.getByRole('combobox', { name: 'Сравнение', exact: true }),
  ).toBeEnabled();
  await allTime.click();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).not.toHaveURL(/allTime/);
  await openFilters();
  await expect(
    page.getByRole('button', { name: 'Этот месяц', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('company analytics creator filter uses initials while searching full names', async ({
  page,
  api,
}, info) => {
  api.analytics.options.creators = [
    { id: '1', name: 'Кузнецов Кирилл Маратович', role: 'admin' },
    { id: '2', name: 'Иванова Анна Сергеевна', role: 'designer' },
    { id: '3', name: 'Петров Илья', role: 'designer' },
    { id: '4', name: 'Смирнов', role: 'designer' },
  ];
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  const creators = page.getByRole('combobox', {
    name: 'Создатели заказов',
    exact: true,
  });
  await creators.click();
  const popup = page.locator(
    '.ant-select-dropdown:has(#analytics-filters_creatorIds_list)',
  );
  await expect(popup).toBeVisible();
  await expect(popup).not.toHaveClass(/ant-slide-up-(enter|appear|leave)/);
  await expect(popup.locator('.ant-select-item-option-content')).toHaveText([
    'Кузнецов К. М. · Администратор',
    'Иванова А. С.',
    'Петров И.',
    'Смирнов',
  ]);
  await expect(
    popup.getByText('Иванова А. С.', { exact: true }).locator('..'),
  ).toHaveAttribute('title', 'Иванова Анна Сергеевна');
  await popup.screenshot({
    path: info.outputPath('analytics-creator-initials.png'),
    animations: 'disabled',
  });
  await creators.fill('Анна Сергеевна');
  await expect(popup.locator('.ant-select-item-option-content')).toHaveText([
    'Иванова А. С.',
  ]);
  await popup.getByText('Иванова А. С.', { exact: true }).click();
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Иванова А. С.' }),
  ).toBeVisible();
  await creators.press('Escape');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .toContain('creatorIds=2');
});

test('company analytics overview reconciles summaries and opens scoped details', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await expect(page.locator('.analytics-kpis')).toContainText(
    /18\s197\s500,00\s₽/,
  );
  await expect(page.locator('.analytics-kpis')).toContainText(/293\s508,06\s₽/);
  await expect(page.locator('.analytics-kpis')).toContainText(
    /14\s020\s000,00\s₽/,
  );
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Состав суммы заказов' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Оплаты под контролем', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText('Требует внимания', { exact: true })).toHaveCount(
    0,
  );
  await expect(page.locator('.analytics-action-strip')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Салоны: вклад в сумму заказов' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Все салоны', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: /^Сумма оформленных заказов/ })
    .click();
  const detail = page.getByRole('dialog', {
    name: 'Сумма оформленных заказов',
    exact: true,
  });
  await expect(detail).toContainText('Записей: 62');
  await expect(detail).toContainText(/Итого: 18\s197\s500,00\s₽/);
  await page.screenshot({
    path: info.outputPath('analytics-order-details.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await detail
    .getByRole('button', { name: 'Следующая страница', exact: true })
    .click();
  await expect
    .poll(() => api.analyticsDetailsQueries.at(-1))
    .toContain('page=2');
  await page
    .getByRole('button', { name: 'Закрыть подробности', exact: true })
    .click();
  const point = page.getByRole('button', { name: /Заказы за 10.10.2026:/ });
  await point.focus();
  await expect(page.locator('.analytics-bar-focus:visible')).toContainText(
    '10.10.2026',
  );
  await page.locator('.analytics-trend .analytics-trend-chart').screenshot({
    path: info.outputPath('analytics-focused-chart.png'),
    animations: 'disabled',
  });
  await point.press('Enter');
  await expect
    .poll(() => api.analyticsDetailsQueries.at(-1))
    .toContain('dateFrom=2026-10-10&dateTo=2026-10-10');
  await expect(page.getByRole('dialog')).toContainText('Записей: 2');
  await page
    .getByRole('button', { name: 'Закрыть подробности', exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('analytics-overview.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics overview supports chart tables and contract-kind details', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Показать таблицу', exact: true })
    .click();
  await expect(page.locator('.analytics-trend .ant-table')).toContainText(
    'Сумма сравнения',
  );
  await page
    .getByRole('button', { name: 'Скрыть таблицу', exact: true })
    .click();
  await page.getByText('Количество', { exact: true }).click();
  await expect(
    page.getByRole('group', { name: 'График оформленных заказов' }),
  ).toBeVisible();
  await page
    .locator('.analytics-mix-legend')
    .getByRole('button', { name: /^Корпусная мебель/ })
    .click();
  await expect
    .poll(() => api.analyticsDetailsQueries.at(-1))
    .toContain('kind=furniture');
  expect(api.analyticsDetailsQueries.at(-1)).toContain(
    'productType=cabinetFurniture',
  );
  await expect(page.getByRole('dialog')).toContainText(
    'Суммы только по выбранному типу изделия',
  );
  await expect(page.getByRole('dialog')).toContainText(
    /Итого: 7\s340\s000,00\s₽/,
  );
  await page.screenshot({
    path: info.outputPath('analytics-kind-details.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics overview splits furniture by product type and scopes exports', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  const mix = page.locator('.analytics-mix');
  const legend = mix.locator('.analytics-mix-legend');
  await expect(legend.getByRole('button')).toHaveCount(4);
  await expect(
    legend.getByRole('button', { name: /^Корпусная мебель/ }),
  ).toContainText(/7\s340\s000,00\s₽/);
  await expect(legend.getByRole('button', { name: /^Кровати/ })).toContainText(
    /7\s860\s000,00\s₽/,
  );
  await expect(legend.getByRole('button', { name: /^Матрасы/ })).toBeVisible();
  await expect(legend.getByRole('button', { name: /^Услуги/ })).toBeVisible();
  await expect(legend.getByRole('button', { name: /^Мебель/ })).toHaveCount(0);
  await expect(
    legend.getByRole('button', { name: /^Корпусная мебель/ }),
  ).toContainText('40,3%');
  await expect(legend.getByRole('button', { name: /^Кровати/ })).toContainText(
    '43,2%',
  );
  await mix.screenshot({
    path: info.outputPath('analytics-product-type-mix.png'),
    animations: 'disabled',
  });
  await legend.getByRole('button', { name: /^Кровати/ }).click();
  const details = page.getByRole('dialog', {
    name: 'Кровати · суммы договоров',
    exact: true,
  });
  await expect(details).toContainText(/Итого: 7\s860\s000,00\s₽/);
  await expect(details).toContainText('Записей: 31');
  expect(api.analyticsDetailsQueries.at(-1)).toContain(
    'kind=furniture&productType=bed',
  );
  await readAnalyticsDownload(
    page,
    details.getByRole('button', {
      name: 'Экспорт списка заказов CSV',
      exact: true,
    }),
    info,
    'analytics-bed-orders.csv',
  );
  expect(api.analyticsCsvQueries.at(-1)).toContain(
    'kind=furniture&productType=bed',
  );
  await page
    .getByRole('button', { name: 'Закрыть подробности', exact: true })
    .click();
  await legend.getByRole('button', { name: /^Корпусная мебель/ }).click();
  const cabinet = page.getByRole('dialog', {
    name: 'Корпусная мебель · суммы договоров',
    exact: true,
  });
  await expect(cabinet).toContainText(/Итого: 7\s340\s000,00\s₽/);
  await expect(cabinet).toContainText('Записей: 31');
  expect(api.analyticsDetailsQueries.at(-1)).toContain(
    'productType=cabinetFurniture',
  );
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
});

test('company analytics overview handles zero comparison and incoming payment detail recovery', async ({
  page,
  api,
}, info) => {
  api.analyticsOverview.comparisonSummary = {
    orderCount: 0,
    salesAmount: '0.00',
    averageOrderAmount: null,
    receiptsAmount: '0.00',
  };
  api.analyticsOverview.summary.receiptsAmount = '100.10';
  await page.goto(`/analytics?${period}`);
  await expect(page.locator('.analytics-kpis')).toContainText(
    'Нет базы для сравнения',
  );
  await expect(page.locator('.analytics-kpis')).toContainText(/100,10\s₽/);
  api.fail('GET', '/api/v1/statistics/company/details', {
    status: 500,
    message: 'Raw database error.',
  });
  await page.getByRole('button', { name: /^Поступления/ }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Не удалось загрузить подробности',
  );
  await expect(page.getByText('Raw database error.')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/details');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Повторить', exact: true })
    .click();
  await expect(page.getByRole('dialog')).not.toContainText('Возврат');
  await expect(page.getByRole('dialog')).toContainText(/Итого: 100,10\s₽/);
  await page.screenshot({
    path: info.outputPath('analytics-payment-details.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics showrooms load independently in overview and retry failed reads', async ({
  page,
  api,
}, info) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/statistics/company/team?**', async (route) => {
    await gate;
    await route.fallback();
  });
  api.fail('GET', '/api/v1/statistics/company/team', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await expect(
    page.getByLabel('Загрузка показателей салонов', { exact: true }),
  ).toBeVisible();
  release();
  const section = page.getByRole('region', {
    name: 'Показатели салонов',
    exact: true,
  });
  await expect(section.getByRole('alert')).toContainText(
    'Не удалось загрузить показатели салонов',
  );
  await expect(page.locator('.analytics-kpi')).toHaveCount(4);
  await section.screenshot({
    path: info.outputPath('analytics-showrooms-error.png'),
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/statistics/company/team');
  await section
    .getByRole('button', { name: 'Повторить загрузку салонов', exact: true })
    .click();
  await expect(
    section.getByRole('heading', { name: 'Показатели салонов', exact: true }),
  ).toBeVisible();
  await expect(section.locator('tbody tr.ant-table-row')).toHaveCount(3);
  await section.screenshot({
    path: info.outputPath('analytics-showrooms-loaded.png'),
    animations: 'disabled',
  });
});

test('company analytics team reconciles showroom metrics and drills into creators and orders', async ({
  page,
  api,
}, info) => {
  api.analytics.options.showrooms.push({
    ...fixtureShowroom,
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Салон без заказов',
    code: 'SPB-03',
  });
  for (let i = 3; i <= 14; i++)
    api.analytics.options.creators.push({
      id: String(i),
      name: `Сотрудник Без заказов ${i}`,
      role: 'designer',
    });
  await page.goto(`/analytics?${period}`);
  await expect(
    page.locator('.analytics-team > .analytics-team-summary'),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', {
      name: 'Салоны · сравнительный рейтинг',
      exact: true,
    }),
  ).toHaveCount(0);
  const showrooms = page.locator('.analytics-team-showrooms');
  await expect(showrooms.locator('tbody tr.ant-table-row')).toHaveCount(4);
  await expect(showrooms).toContainText('Салон без заказов');
  await expect(showrooms).toContainText('Архив');
  await expect(showrooms).toContainText('Без салона');
  await expect(
    showrooms.locator('tbody tr.ant-table-row').first(),
  ).toContainText(/9\s690\s000,00\s₽/);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('analytics-showrooms-overview.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  await expect(page).toHaveURL(/view=team/);
  await expect(
    page.getByRole('heading', { name: 'Показатели салонов', exact: true }),
  ).toHaveCount(0);
  const creators = page.locator('.analytics-team-creators').first();
  await expect(creators).toContainText('Администратор Алексей');
  await creators
    .getByRole('button', { name: 'Следующая страница', exact: true })
    .click();
  await expect(creators).toContainText('Сотрудник Без заказов');
  await creators
    .getByRole('button', { name: 'Предыдущая страница', exact: true })
    .click();
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  await showrooms
    .getByRole('button', { name: fixtureShowroom.name, exact: true })
    .click();
  const drawer = page.getByRole('dialog', {
    name: `Салон · ${fixtureShowroom.name}`,
    exact: true,
  });
  await expect(drawer.locator('.analytics-team-summary')).toContainText(
    /9\s690\s000,00\s₽/,
  );
  await expect(
    drawer.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toBeVisible();
  await drawer.screenshot({
    path: info.outputPath('analytics-showroom-drilldown.png'),
    animations: 'disabled',
  });
  await drawer.locator('.analytics-trend').screenshot({
    path: info.outputPath('analytics-showroom-trend.png'),
    animations: 'disabled',
  });
  await drawer.locator('.analytics-team-creators h2').scrollIntoViewIfNeeded();
  await drawer.screenshot({
    path: info.outputPath('analytics-showroom-creators.png'),
    animations: 'disabled',
  });
  await drawer
    .getByRole('button', { name: 'Администратор Алексей', exact: true })
    .click();
  const details = page.getByRole('dialog', {
    name: 'Заказы · Администратор Алексей',
    exact: true,
  });
  await expect(details).toContainText('Записей: 8');
  await expect(details).toContainText(/Итого: 2\s400\s000,00\s₽/);
  expect(api.analyticsDetailsQueries.at(-1)).toContain(
    `showroomIds=${fixtureShowroom.id}`,
  );
  expect(api.analyticsDetailsQueries.at(-1)).toContain('creatorIds=1');
  await details.getByRole('button', { name: 'Закрыть подробности' }).click();
  await drawer.getByRole('button', { name: 'Открыть заказы салона' }).click();
  const orders = page.getByRole('dialog', {
    name: `Заказы · ${fixtureShowroom.name}`,
    exact: true,
  });
  await expect(orders).toContainText('Записей: 32');
  await expect(orders).toContainText(/Итого: 9\s690\s000,00\s₽/);
  await orders.getByRole('button', { name: 'Закрыть подробности' }).click();
  await drawer.getByRole('button', { name: 'Закрыть анализ салона' }).click();
  await page.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  await expect(page).not.toHaveURL(/view=team/);
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'Вклад сотрудников в общие результаты' }),
  ).toBeVisible();
  expect(api.analyticsTeamQueries[0]).toContain(period);
});

test('company analytics team preserves multiple showroom and creator filters with sortable tables', async ({
  page,
  api,
}, info) => {
  const query = `${period.replace('comparison=previous', 'comparison=none')}&showroomIds=${fixtureShowroom.id}&showroomIds=10000000-0000-4000-8000-000000000002&creatorIds=2`;
  await page.goto(`/analytics?${query}`);
  await expect(page.locator('.analytics-team-showrooms')).toContainText(
    /7\s290\s000,00\s₽/,
  );
  await expect(
    page.locator('.analytics-team-showrooms tbody tr.ant-table-row'),
  ).toHaveCount(2);
  const creators = page.locator('.analytics-team-creators');
  await expect(page.locator('.analytics-team-showrooms')).not.toContainText(
    'Изменение суммы',
  );
  const table = page.locator('.analytics-team-showrooms');
  await table
    .getByRole('columnheader', { name: 'Заказов', exact: true })
    .click();
  await expect(table.locator('tbody tr.ant-table-row').first()).toContainText(
    fixtureShowroom.name,
  );
  await page.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  await expect(creators).toContainText('Иванова Анна Сергеевна');
  await expect(creators).not.toContainText('Администратор Алексей');
  await creators
    .getByRole('textbox', { name: 'Поиск создателя в таблице' })
    .fill('Нет такого');
  await expect(creators).toContainText('Нет подходящих сотрудников');
  await creators
    .getByRole('textbox', { name: 'Поиск создателя в таблице' })
    .fill('Иванова');
  await creators
    .getByRole('button', { name: 'Иванова Анна Сергеевна', exact: true })
    .click();
  const detail = page.getByRole('dialog', {
    name: 'Заказы · Иванова Анна Сергеевна',
    exact: true,
  });
  await expect(detail).toContainText('Записей: 50');
  await expect(detail).toContainText(/Итого: 14\s560\s000,00\s₽/);
  await detail.screenshot({
    path: info.outputPath('analytics-team-orders.png'),
    animations: 'disabled',
  });
  await detail.getByRole('button', { name: 'Закрыть подробности' }).click();
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  await expect(page).toHaveURL(/creatorIds=2/);
  await expect(page).toHaveURL(new RegExp(`showroomIds=${fixtureShowroom.id}`));
  expect(api.analyticsTeamQueries[0]).toContain('comparison=none');
});

test('company analytics team recovers from errors and retains zero activity rows', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/team', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}&view=team`);
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить данные аналитики',
  );
  api.recover('GET', '/api/v1/statistics/company/team');
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Вклад сотрудников в общие результаты' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Показатели салонов', exact: true }),
  ).toBeVisible();
  api.fail('GET', '/api/v1/statistics/company/team', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page
    .locator('.analytics-team-showrooms')
    .getByRole('button', { name: fixtureShowroom.name, exact: true })
    .click();
  const drawer = page.getByRole('dialog', {
    name: `Салон · ${fixtureShowroom.name}`,
    exact: true,
  });
  await expect(drawer.getByRole('alert')).toContainText(
    'Не удалось загрузить анализ салона',
  );
  api.recover('GET', '/api/v1/statistics/company/team');
  await drawer.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(drawer.locator('.analytics-team-summary')).toContainText(
    /9\s690\s000,00\s₽/,
  );
  await drawer.getByRole('button', { name: 'Закрыть анализ салона' }).click();
  await page.goto(
    '/analytics?dateFrom=2027-01-01&dateTo=2027-01-31&comparison=none',
  );
  await expect(
    page.locator('.analytics-team-showrooms tbody tr.ant-table-row'),
  ).toHaveCount(2);
  await expect(page.locator('.analytics-team-showrooms')).toContainText('0,00');
  await page.screenshot({
    path: info.outputPath('analytics-showrooms-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Нет заказов за выбранный период',
  );
  await expect(page.locator('.analytics-team-creators')).toContainText(
    'Администратор Алексей',
  );
  await page.screenshot({
    path: info.outputPath('analytics-team-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics payments reconcile cash charts and the paginated payment ledger', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await page.getByRole('link', { name: 'Рассрочки', exact: true }).click();
  await expect(page).toHaveURL(/view=payments/);
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Динамика платежей', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Показатель динамики платежей')).toHaveCount(0);
  const ledger = page.locator('.analytics-payment-ledger');
  await expect(ledger.locator('.analytics-detail-total')).toContainText(
    'Записей: 58',
  );
  await expect(ledger.locator('.analytics-detail-total')).toContainText(
    /14\s020\s000,00\s₽/,
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  await page.screenshot({
    path: info.outputPath('analytics-payments.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await ledger
    .getByRole('button', { name: 'Следующая страница', exact: true })
    .click();
  await expect
    .poll(() => api.analyticsPaymentDetailsQueries.at(-1))
    .toContain('page=2');
  expect(api.analyticsPaymentDetailsQueries.at(-1)).not.toContain('direction=');
  await ledger
    .getByRole('button', { name: /История платежей по договору/ })
    .first()
    .click();
  const history = page.getByRole('dialog', { name: /История платежей ·/ });
  await expect(history).toContainText(
    'Полная история договора, вне периода аналитики.',
  );
  await expect(history).toContainText(/09.2026/);
  await history.screenshot({
    path: info.outputPath('analytics-contract-history.png'),
    animations: 'disabled',
  });
  await history
    .getByRole('button', { name: 'Закрыть историю платежей' })
    .click();
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  const chart = page.locator('.analytics-cash-chart');
  await chart.getByRole('button', { name: /Платежи за 29.10.2026:/ }).click();
  const receipts = page.getByRole('dialog', {
    name: 'Платежи за период',
    exact: true,
  });
  await expect(receipts.locator('.analytics-detail-total')).toContainText(
    /240\s000,00\s₽/,
  );
  expect(api.analyticsPaymentDetailsQueries.at(-1)).not.toContain('direction=');
  await receipts
    .getByRole('button', { name: 'Закрыть список платежей' })
    .click();
  const bar = chart.getByRole('button', { name: /Платежи за 01.10.2026:/ });
  await bar.focus();
  await expect(page.locator('#analytics-cash-tooltip')).toContainText(
    'Поступления',
  );
  await bar.press('Enter');
  const details = page.getByRole('dialog', {
    name: 'Платежи за период',
    exact: true,
  });
  await expect(details.locator('.analytics-detail-total')).toContainText(
    'Записей: 2',
  );
  expect(api.analyticsPaymentDetailsQueries.at(-1)).toContain(
    'dateFrom=2026-10-01',
  );
  expect(api.analyticsPaymentDetailsQueries.at(-1)).toContain(
    'dateTo=2026-10-01',
  );
  await details
    .getByRole('button', { name: 'Закрыть список платежей' })
    .click();
  await chart
    .getByRole('button', { name: 'Показать таблицу платежей' })
    .click();
  await expect(
    chart.getByRole('columnheader', { name: 'Операций всего', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  await expect(page).toHaveURL(/dateFrom=2026-10-01/);
  await page.goBack();
  await expect(page).not.toHaveURL(/view=payments/);
  await page.goto(
    '/analytics?dateFrom=2026-10-28&dateTo=2026-10-31&comparison=previous',
  );
  const receiptChart = page.locator('.analytics-cash-chart');
  await expect(
    receiptChart.getByRole('button', {
      name: 'Показать таблицу платежей',
      exact: true,
    }),
  ).toBeVisible();
  await receiptChart.screenshot({
    path: info.outputPath('analytics-receipt-cash.png'),
    animations: 'disabled',
  });
  const receiptBar = receiptChart.getByRole('button', {
    name: /Платежи за 28.10.2026:/,
  });
  await expect(receiptBar).toBeVisible();
  expect((await receiptBar.boundingBox())?.height).toBeGreaterThan(0);
  await receiptBar.focus();
  await receiptBar.press('Enter');
  await expect(
    page
      .getByRole('dialog', { name: 'Платежи за период', exact: true })
      .locator('.analytics-detail-total'),
  ).toContainText(/240\s000,00\s₽/);
});

test('company analytics overview loads payment dynamics independently and recovers without false zeros', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/payments', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(
    `/analytics?${period}&creatorIds=2&showroomIds=${fixtureShowroom.id}`,
  );
  await expect(
    page.getByRole('link', { name: 'Рассрочки', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.analytics-trend')).toBeVisible();
  await expect(page.locator('.analytics-mix')).toBeVisible();
  const chart = page.locator('.analytics-cash-chart');
  await expect(chart.getByRole('alert')).toContainText(
    'Не удалось загрузить динамику платежей',
  );
  await expect(
    chart.getByRole('button', {
      name: 'Показать таблицу платежей',
      exact: true,
    }),
  ).toHaveCount(0);
  await chart.screenshot({
    path: info.outputPath('analytics-overview-payment-error.png'),
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/statistics/company/payments');
  await chart.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(
    chart.getByRole('button', {
      name: 'Показать таблицу платежей',
      exact: true,
    }),
  ).toBeVisible();
  expect(api.analyticsPaymentsQueries.at(-1)).toContain('creatorIds=2');
  expect(api.analyticsPaymentsQueries.at(-1)).toContain(
    `showroomIds=${fixtureShowroom.id}`,
  );
  await chart.screenshot({
    path: info.outputPath('analytics-overview-payment-chart.png'),
    animations: 'disabled',
  });
});

test('company analytics payments separate overdue aging and actual current-month schedule balances', async ({
  page,
  api,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-11-05T09:00:00Z'));
  await page.goto(`/analytics?${period}&view=payments`);
  const monthCard = page
    .locator('.analytics-payment-exposure')
    .getByRole('button', { name: /Остаток к оплате на текущий месяц/ });
  await expect(monthCard).toContainText(/1\s480\s000,00\s₽/);
  await expect(monthCard).toContainText('Заказов: 8');
  await expect(page.locator('.analytics-payment-exposure button')).toHaveCount(
    3,
  );
  await expect(
    page.getByText('По графику сегодня', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('По графику на 30 дней', { exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('.analytics-payment-current')).toContainText(
    'Без графика: 1 из 13 рассрочек',
  );
  await expect(
    page.locator('.analytics-payment-exposure .overdue'),
  ).toContainText('Заказов: 6');
  const attention = page.getByRole('region', {
    name: 'Требует внимания',
    exact: true,
  });
  await expect(attention.getByRole('button')).toHaveText(
    'Просроченные рассрочки · 6',
  );
  await attention.screenshot({
    path: info.outputPath('analytics-payment-attention.png'),
    animations: 'disabled',
  });
  await attention.getByRole('button').click();
  const allOverdue = page.getByRole('dialog', {
    name: 'Просроченные рассрочки',
    exact: true,
  });
  await expect(allOverdue.locator('.analytics-detail-total')).toContainText(
    'Записей: 8',
  );
  await expect(allOverdue.locator('.analytics-detail-total')).toContainText(
    /840\s000,00\s₽/,
  );
  const overdueParams = new URLSearchParams(
    api.analyticsPaymentDetailsQueries.at(-1)!,
  );
  expect(overdueParams.get('view')).toBe('overdue');
  expect(overdueParams.has('bucket')).toBe(false);
  await allOverdue
    .getByRole('button', { name: 'Закрыть список платежей' })
    .click();
  await page.locator('.analytics-aging-buckets button').first().click();
  const overdue = page.getByRole('dialog', {
    name: 'Просроченные рассрочки',
    exact: true,
  });
  await expect(overdue.locator('.analytics-detail-total')).toContainText(
    'Записей: 3',
  );
  await expect(overdue.locator('.analytics-detail-total')).toContainText(
    /300\s000,00\s₽/,
  );
  await expect(overdue).toContainText(/200\s000,00\s₽/);
  await expect(overdue).toContainText(/80\s000,00\s₽/);
  await expect(overdue).toContainText('Покупатель Тестовый');
  expect(api.analyticsPaymentDetailsQueries.at(-1)).toContain('bucket=1-7');
  await overdue.screenshot({
    path: info.outputPath('analytics-payment-aging.png'),
    animations: 'disabled',
  });
  await overdue
    .getByRole('button', { name: 'Закрыть список платежей' })
    .click();
  await monthCard.click();
  const month = page.getByRole('dialog', {
    name: 'Остаток к оплате на текущий месяц',
    exact: true,
  });
  await expect(month).toContainText('01.11.2026 — 30.11.2026');
  await expect(month.locator('.analytics-detail-total')).toContainText(
    'Записей: 10',
  );
  await expect(month.locator('.analytics-detail-total')).toContainText(
    /1\s480\s000,00\s₽/,
  );
  await expect(month).toContainText('01.11.2026');
  await expect(month).toContainText('30.11.2026');
  await expect(month).not.toContainText('01.12.2026');
  expect(api.analyticsPaymentDetailsQueries.at(-1)).toContain(
    'view=currentMonth',
  );
  await month.screenshot({
    path: info.outputPath('analytics-current-month-details.png'),
    animations: 'disabled',
  });
  await month.getByRole('button', { name: 'Закрыть список платежей' }).click();
  await page.getByRole('button', { name: 'Показать даты и суммы' }).click();
  await page
    .locator('.analytics-payment-month')
    .getByRole('button', { name: '06.11.2026', exact: true })
    .click();
  const future = page.getByRole('dialog', {
    name: 'Остаток к оплате на текущий месяц',
    exact: true,
  });
  await expect(future.locator('.analytics-detail-total')).toContainText(
    /160\s000,00\s₽/,
  );
  await expect(future).toContainText(/40\s000,00\s₽/);
  expect(api.analyticsPaymentDetailsQueries.at(-1)).toContain(
    'dueDate=2026-11-06',
  );
  await future.getByRole('button', { name: 'Закрыть список платежей' }).click();
  await page.goto(
    '/analytics?dateFrom=2027-01-01&dateTo=2027-01-31&comparison=none&view=payments',
  );
  await expect(page.locator('.analytics-cash-chart')).toHaveCount(0);
  await expect(page.locator('.analytics-payment-current')).toContainText(
    /7\s320\s000,00\s₽/,
  );
  await expect(page.locator('.analytics-payment-current')).toContainText(
    /840\s000,00\s₽/,
  );
  await expect(monthCard).toContainText(/1\s480\s000,00\s₽/);
  await expect(page.locator('.analytics-payment-month')).toContainText(
    '01.11.2026 — 30.11.2026',
  );
  await page.locator('.analytics-payment-month').screenshot({
    path: info.outputPath('analytics-current-month-chart.png'),
    animations: 'disabled',
  });
});

test('company analytics payments recover summary, ledger and history errors without showing false zeros', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/payments', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}&view=payments`);
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить данные аналитики',
  );
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/payments');
  api.fail('GET', '/api/v1/statistics/company/payment-details', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  const ledger = page.locator('.analytics-payment-ledger');
  await expect(ledger.getByRole('alert')).toContainText(
    'Не удалось загрузить список платежей',
  );
  await expect(page.locator('.analytics-payment-current')).toBeVisible();
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/payment-details');
  await ledger.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(ledger.locator('.analytics-detail-total')).toContainText(
    'Записей: 58',
  );
  api.fail('GET', '/api/v1/contracts/analytics-finance-contract-0/payments', {
    status: 500,
    message: 'Database unavailable.',
  });
  await ledger
    .getByRole('button', { name: /История платежей по договору/ })
    .first()
    .click();
  const history = page.getByRole('dialog', { name: /История платежей ·/ });
  await expect(history.getByRole('alert')).toContainText(
    'Не удалось загрузить историю платежей',
  );
  await history.screenshot({
    path: info.outputPath('analytics-payment-history-error.png'),
    animations: 'disabled',
  });
  api.recover('GET', '/api/v1/contracts/analytics-finance-contract-0/payments');
  await history.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(history).toContainText('Оплачено');
});

test('company analytics payments show empty schedules and preserve dimension filters', async ({
  page,
  api,
}, info) => {
  api.analyticsFinanceMode = 'all';
  await page.goto(
    `/analytics?${period.replace('comparison=previous', 'comparison=none')}&view=payments&showroomIds=${fixtureShowroom.id}&creatorIds=2`,
  );
  await expect(
    page.getByRole('region', { name: 'Требует внимания' }).getByRole('button'),
  ).toHaveText('Просроченные рассрочки · 0');
  await expect(page.locator('.analytics-cash-chart')).toHaveCount(0);
  await expect(page.locator('.analytics-payment-month')).toContainText(
    'Нет оставшихся платежей по графику за текущий месяц',
  );
  await expect(page.locator('.analytics-payment-ledger')).toContainText(
    'Нет подходящих платежей',
  );
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('analytics-payments-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
  expect(api.analyticsPaymentsQueries.at(-1)).toContain(
    `showroomIds=${fixtureShowroom.id}`,
  );
  expect(api.analyticsPaymentDetailsQueries.at(-1)).toContain('creatorIds=2');
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  await expect(page).toHaveURL(/creatorIds=2/);
  await expect(page).toHaveURL(new RegExp(`showroomIds=${fixtureShowroom.id}`));
  await expect(page.locator('.analytics-cash-chart')).toContainText(
    'Нет платежей за выбранный период',
  );
});

test('company analytics composition reconciles buyers, contract mix and unknown mattress quantities', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await page
    .getByRole('link', { name: 'Клиенты и состав', exact: true })
    .click();
  await expect(page).toHaveURL(/view=composition/);
  await expect(page.locator('.analytics-composition-primary')).toContainText(
    '29',
  );
  await expect(page.locator('.analytics-composition-kpis')).toContainText(
    '≥ 20',
  );
  await expect(page.locator('.analytics-composition-kpis')).toContainText(
    '10 из 29 покупателей',
  );
  await expect(page.locator('.analytics-buyer-types')).toContainText(
    '5 · 17,2%',
  );
  await expect(page.locator('.analytics-contract-mix')).toContainText(
    /18\s197\s500,00\s₽/,
  );
  await expect(page.locator('.analytics-composition')).toContainText(
    'Без привязанного клиента: 4 из 62 заказов',
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  const buyers = page.locator('.analytics-buyers');
  await expect(buyers.locator('.analytics-detail-total')).toContainText(
    'Покупателей: 29',
  );
  await page.screenshot({
    path: info.outputPath('analytics-composition.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await buyers
    .getByRole('button', { name: 'Следующая страница', exact: true })
    .click();
  await expect.poll(() => api.analyticsBuyerQueries.at(-1)).toContain('page=2');
  await page
    .locator('.analytics-buyer-segment-buttons')
    .getByRole('button', { name: /Повторные/ })
    .click();
  await expect(buyers.locator('.analytics-detail-total')).toContainText(
    'Покупателей: 10',
  );
  await buyers
    .getByRole('button', { name: 'Петрова Анна Сергеевна', exact: true })
    .click();
  const customer = page.getByRole('dialog', {
    name: 'Заказы · Петрова Анна Сергеевна',
    exact: true,
  });
  await expect(customer).toContainText('Записей: 2');
  await expect(customer).toContainText(/595\s000,00\s₽/);
  expect(
    new URLSearchParams(api.analyticsDetailsQueries.at(-1)).get('customerId'),
  ).toBe('30000000-0000-4000-8000-000000000001');
  await customer.getByRole('button', { name: 'Закрыть подробности' }).click();
  const mattress = page.locator('.analytics-mattress-series');
  const unknown = mattress
    .locator('tbody tr.ant-table-row')
    .filter({ hasText: 'Серия не указана' });
  await expect(unknown).toContainText('Неизвестно');
  await expect(unknown).toContainText('—');
  await mattress.getByRole('button', { name: 'Комфорт', exact: true }).click();
  const series = page.getByRole('dialog', {
    name: 'Матрасы · Комфорт',
    exact: true,
  });
  await expect(series).toContainText('Записей: 4');
  await expect(series).toContainText(/400\s000,00\s₽/);
  expect(
    new URLSearchParams(api.analyticsDetailsQueries.at(-1)).get(
      'mattressSeries',
    ),
  ).toBe('Комфорт');
  await series.getByRole('button', { name: 'Закрыть подробности' }).click();
  await mattress
    .getByRole('button', { name: 'Серия не указана', exact: true })
    .click();
  const missing = page.getByRole('dialog', {
    name: 'Матрасы · Серия не указана',
    exact: true,
  });
  await expect(missing).toContainText('Записей: 1');
  await expect(missing).toContainText(/160\s000,00\s₽/);
  expect(api.analyticsDetailsQueries.at(-1)).toContain(
    'mattressDetails=unknown',
  );
  await missing.getByRole('button', { name: 'Закрыть подробности' }).click();
  await page
    .locator('.analytics-buyer-type-legend')
    .getByRole('button', { name: /Юридические лица/ })
    .click();
  await expect(buyers.locator('.analytics-detail-total')).toContainText(
    'Покупателей: 5',
  );
  expect(api.analyticsBuyerQueries.at(-1)).toContain('type=legalEntity');
});

test('company analytics composition classifies prior buyers across excluded showrooms and creators', async ({
  page,
  api,
}, info) => {
  await page.goto(
    `/analytics?${period}&view=composition&showroomIds=${fixtureShowroom.id}&creatorIds=2`,
  );
  const buyers = page.locator('.analytics-buyers');
  await expect(page.locator('.analytics-composition-primary')).toContainText(
    '24',
  );
  await expect(
    page.locator('.analytics-composition-kpis').getByText('—', { exact: true }),
  ).toBeVisible();
  await buyers
    .getByRole('textbox', { name: 'Поиск покупателя в аналитике' })
    .fill('Петрова');
  await buyers.getByRole('button', { name: 'Найти', exact: true }).click();
  await expect(buyers.locator('.analytics-detail-total')).toContainText(
    'Покупателей: 1',
  );
  await expect(buyers).toContainText('Повторный');
  await expect(buyers).toContainText('15.06.2025');
  await buyers.screenshot({
    path: info.outputPath('analytics-buyer-classification.png'),
    animations: 'disabled',
  });
  await buyers
    .getByRole('button', { name: 'Петрова Анна Сергеевна', exact: true })
    .click();
  const detail = page.getByRole('dialog', {
    name: 'Заказы · Петрова Анна Сергеевна',
    exact: true,
  });
  await expect(detail).toContainText('Записей: 1');
  await expect(detail).toContainText(/295\s000,00\s₽/);
  expect(api.analyticsDetailsQueries.at(-1)).toContain(
    `showroomIds=${fixtureShowroom.id}`,
  );
  expect(api.analyticsDetailsQueries.at(-1)).toContain('creatorIds=2');
  await detail.getByRole('button', { name: 'Закрыть подробности' }).click();
  await page.getByRole('link', { name: 'Обзор', exact: true }).click();
  await expect(page).toHaveURL(/creatorIds=2/);
  await page.goBack();
  await expect(page).toHaveURL(/view=composition/);
});

test('company analytics composition discloses service mismatches and scopes nonzero service orders', async ({
  page,
  api,
}, info) => {
  api.analyticsCompositionMode = 'mismatch';
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(page.locator('.analytics-service-mismatch')).toContainText(
    'Договоров с расхождениями по услугам: 1',
  );
  await expect(page.locator('.analytics-service-mismatch')).toContainText(
    /−100\s000,00\s₽/,
  );
  await expect(page.locator('.analytics-service-mix')).toContainText(
    /1\s937\s500,00\s₽/,
  );
  await expect(page.locator('.analytics-contract-mix')).toContainText(
    /1\s837\s500,00\s₽/,
  );
  await expect(
    page.locator('.analytics-service-mix .analytics-composition-bars > button'),
  ).toHaveCount(2);
  await expect(
    page
      .locator('.analytics-service-mix')
      .getByText('Прочие услуги', { exact: true }),
  ).toHaveCount(0);
  await page.locator('.analytics-service-mix').screenshot({
    path: info.outputPath('analytics-services.png'),
    animations: 'disabled',
  });
  await page
    .locator('.analytics-service-mix')
    .getByRole('button', { name: /Доставка/ })
    .click();
  const service = page.getByRole('dialog', {
    name: 'Услуги · Доставка',
    exact: true,
  });
  await expect(service).toContainText('Записей: 52');
  await expect(service).toContainText(/1\s050\s000,00\s₽/);
  expect(api.analyticsDetailsQueries.at(-1)).toContain('kind=services');
  expect(api.analyticsDetailsQueries.at(-1)).toContain('serviceKind=delivery');
  await service.getByRole('button', { name: 'Закрыть подробности' }).click();
  await page
    .locator('.analytics-contract-mix')
    .getByRole('button', { name: /Мебель/ })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Заказы · Мебель', exact: true }),
  ).toContainText(/15\s200\s000,00\s₽/);
});

test('company analytics composition retries failed buyer reads and distinguishes empty data from unknown quantities', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/composition', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить данные аналитики',
  );
  await expect(page.locator('.analytics-composition-kpis')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/composition');
  api.fail('GET', '/api/v1/statistics/company/buyers', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  const buyers = page.locator('.analytics-buyers');
  await expect(buyers.getByRole('alert')).toContainText(
    'Не удалось загрузить покупателей',
  );
  await expect(page.locator('.analytics-composition-primary')).toContainText(
    '29',
  );
  api.recover('GET', '/api/v1/statistics/company/buyers');
  await buyers.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(buyers.locator('.analytics-detail-total')).toContainText(
    'Покупателей: 29',
  );
  api.analyticsCompositionMode = 'empty';
  await page.goto(
    `/analytics?${period.replace('comparison=previous', 'comparison=none')}&view=composition`,
  );
  await expect(page.locator('.analytics-buyer-segments')).toContainText(
    'Нет покупателей с привязанными заказами',
  );
  await expect(page.locator('.analytics-mattress-series')).toContainText(
    'Нет договоров на матрасы за период',
  );
  await expect(page.locator('.analytics-buyers')).toContainText(
    'Нет подходящих покупателей',
  );
  await expect(page.locator('.analytics-composition-kpis')).not.toContainText(
    '≥',
  );
  await expect(page.locator('.analytics-composition-kpis')).not.toContainText(
    'Неизвестно',
  );
  await page.screenshot({
    path: info.outputPath('analytics-composition-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

async function readAnalyticsDownload(
  page: Page,
  button: Locator,
  info: TestInfo,
  filename: string,
) {
  const ready = page.waitForEvent('download');
  await button.click();
  const file = await ready;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  const path = info.outputPath(filename);
  await file.saveAs(path);
  const content = await readFile(path, 'utf8');
  expect(content.charCodeAt(0)).toBe(0xfeff);
  return content;
}

test('company analytics CSV downloads complete order and filtered payment datasets beyond the current page', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await page
    .getByRole('button', { name: /^Сумма оформленных заказов/ })
    .click();
  const orders = page.getByRole('dialog', {
    name: 'Сумма оформленных заказов',
    exact: true,
  });
  await expect(orders).toContainText('Записей: 62');
  await orders
    .getByRole('button', { name: 'Следующая страница', exact: true })
    .click();
  await expect
    .poll(() => api.analyticsDetailsQueries.at(-1))
    .toContain('page=2');
  const csv = await readAnalyticsDownload(
    page,
    orders.getByRole('button', { name: 'Экспорт списка заказов CSV' }),
    info,
    'orders.csv',
  );
  expect(csv.match(/^"analytics-order-/gm)).toHaveLength(62);
  const orderParams = new URLSearchParams(
    api.analyticsCsvQueries.at(-1)!.split('?')[1],
  );
  expect(orderParams.get('page')).toBeNull();
  expect(orderParams.get('pageSize')).toBeNull();
  expect(orderParams.get('dateFrom')).toBe('2026-10-01');
  expect(orderParams.get('view')).toBe('orders');
  await orders.locator('.analytics-export-toolbar').screenshot({
    path: info.outputPath('analytics-csv-order-control.png'),
    animations: 'disabled',
  });
  await orders.getByRole('button', { name: 'Закрыть подробности' }).click();
  await page.getByRole('link', { name: 'Рассрочки', exact: true }).click();
  const ledger = page.locator('.analytics-payment-ledger');
  await expect(ledger.locator('.analytics-detail-total')).toContainText(
    'Записей: 58',
  );
  const payments = await readAnalyticsDownload(
    page,
    ledger.getByRole('button', { name: 'Экспорт списка платежей CSV' }),
    info,
    'payments.csv',
  );
  expect(payments.match(/^"finance-payment-/gm)).toHaveLength(58);
  const financeParams = new URLSearchParams(
    api.analyticsCsvQueries.at(-1)!.split('?')[1],
  );
  expect(financeParams.get('direction')).toBeNull();
  expect(financeParams.get('view')).toBe('ledger');
  expect(financeParams.get('page')).toBeNull();
  await ledger.locator('.analytics-payment-record-heading').screenshot({
    path: info.outputPath('analytics-csv-payment-control.png'),
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: /Остаток к оплате на текущий месяц/ })
    .click();
  const month = page.getByRole('dialog', {
    name: 'Остаток к оплате на текущий месяц',
    exact: true,
  });
  await expect(month).toContainText('Записей: 10');
  await readAnalyticsDownload(
    page,
    month.getByRole('button', { name: 'Экспорт списка платежей CSV' }),
    info,
    'current-month.csv',
  );
  expect(
    new URLSearchParams(api.analyticsCsvQueries.at(-1)!.split('?')[1]).get(
      'view',
    ),
  ).toBe('currentMonth');
});

test('company analytics CSV retains showroom sorting, creator search and applied buyer filters', async ({
  page,
  api,
}, info) => {
  await page.goto(
    `/analytics?${period}&showroomIds=${fixtureShowroom.id}&showroomIds=10000000-0000-4000-8000-000000000002&creatorIds=2`,
  );
  const showrooms = page.locator('.analytics-team-showrooms');
  await showrooms
    .getByRole('columnheader', { name: 'Заказов', exact: true })
    .click();
  await readAnalyticsDownload(
    page,
    showrooms.getByRole('button', { name: 'Экспорт салонов CSV' }),
    info,
    'showrooms.csv',
  );
  const sorting = new URLSearchParams(
    api.analyticsCsvQueries.at(-1)!.split('?')[1],
  );
  expect(sorting.get('sort')).toBe('count');
  expect(sorting.get('direction')).toBe('asc');
  expect(sorting.getAll('showroomIds')).toHaveLength(2);
  expect(sorting.get('creatorIds')).toBe('2');
  await page.getByRole('link', { name: 'Сотрудники', exact: true }).click();
  const creators = page.locator('.analytics-team-creators');
  await creators
    .getByRole('textbox', { name: 'Поиск создателя в таблице' })
    .fill('Иванова');
  await readAnalyticsDownload(
    page,
    creators.getByRole('button', { name: 'Экспорт сотрудников CSV' }),
    info,
    'creators.csv',
  );
  const search = new URLSearchParams(
    api.analyticsCsvQueries.at(-1)!.split('?')[1],
  );
  expect(search.get('search')).toBe('Иванова');
  expect(search.get('table')).toBe('creators');
  if (info.project.name === 'desktop') {
    await page.goto(`/analytics?${period}&view=team`);
    const header = creators.getByRole('columnheader', {
      name: 'Салонов',
      exact: true,
    });
    for (const direction of ['asc', 'desc']) {
      await header.click();
      await readAnalyticsDownload(
        page,
        creators.getByRole('button', { name: 'Экспорт сотрудников CSV' }),
        info,
        `creators-showroom-count-${direction}.csv`,
      );
      const sorted = new URLSearchParams(
        api.analyticsCsvQueries.at(-1)!.split('?')[1],
      );
      expect(sorted.get('table')).toBe('creators');
      expect(sorted.get('sort')).toBe('showroomCount');
      expect(sorted.get('direction')).toBe(direction);
    }
    await creators.screenshot({
      path: info.outputPath('analytics-creators-showroom-sort.png'),
      animations: 'disabled',
    });
  }
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(page.locator('.analytics-composition-primary')).toContainText(
    '29',
  );
  const buyers = page.locator('.analytics-buyers');
  const all = await readAnalyticsDownload(
    page,
    buyers.getByRole('button', { name: 'Экспорт покупателей CSV' }),
    info,
    'all-buyers.csv',
  );
  expect(all.match(/^"30000000-/gm)).toHaveLength(29);
  await page
    .locator('.analytics-buyer-segment-buttons')
    .getByRole('button', { name: /Повторные/ })
    .click();
  await buyers
    .getByRole('textbox', { name: 'Поиск покупателя в аналитике' })
    .fill('Петрова');
  await buyers.getByRole('button', { name: 'Найти', exact: true }).click();
  await expect(buyers.locator('.analytics-detail-total')).toContainText(
    'Покупателей: 1',
  );
  await buyers
    .getByRole('textbox', { name: 'Поиск покупателя в аналитике' })
    .fill('Неприменённый поиск');
  const selected = await readAnalyticsDownload(
    page,
    buyers.getByRole('button', { name: 'Экспорт покупателей CSV' }),
    info,
    'selected-buyer.csv',
  );
  expect(selected.match(/^"30000000-/gm)).toHaveLength(1);
  const buyerParams = new URLSearchParams(
    api.analyticsCsvQueries.at(-1)!.split('?')[1],
  );
  expect(buyerParams.get('search')).toBe('Петрова');
  expect(buyerParams.get('segment')).toBe('repeat');
  expect(buyerParams.get('pageSize')).toBeNull();
  await readAnalyticsDownload(
    page,
    page.getByRole('button', { name: 'Экспорт серий матрасов CSV' }),
    info,
    'mattresses.csv',
  );
  expect(
    new URLSearchParams(api.analyticsCsvQueries.at(-1)!.split('?')[1]).get(
      'table',
    ),
  ).toBe('mattressSeries');
  await readAnalyticsDownload(
    page,
    page.getByRole('button', { name: 'Экспорт услуг CSV' }),
    info,
    'services.csv',
  );
  expect(
    new URLSearchParams(api.analyticsCsvQueries.at(-1)!.split('?')[1]).get(
      'table',
    ),
  ).toBe('services');
  await readAnalyticsDownload(
    page,
    page.getByRole('button', { name: 'Экспорт состава заказов CSV' }),
    info,
    'contracts.csv',
  );
  expect(
    new URLSearchParams(api.analyticsCsvQueries.at(-1)!.split('?')[1]).get(
      'table',
    ),
  ).toBe('contracts');
  await page.locator('.analytics-mattress-series').screenshot({
    path: info.outputPath('analytics-csv-composition-control.png'),
    animations: 'disabled',
  });
});

test('company analytics year comparisons retain leap-day and final-day activity in order and payment charts', async ({
  page,
  api,
}, info) => {
  const scope = {
    period: { dateFrom: '2025-02-28', dateTo: '2025-03-01' },
    comparison: 'year' as const,
    comparisonPeriod: { dateFrom: '2024-02-28', dateTo: '2024-03-01' },
    showroomIds: [],
    creatorIds: [],
  };
  api.analyticsOverview.daily = [
    { date: '2025-02-28', salesAmount: '20.00', orderCount: 1 },
    { date: '2025-03-01', salesAmount: '30.00', orderCount: 1 },
  ];
  api.analyticsOverview.comparisonDaily = [
    { date: '2024-02-28', salesAmount: '10.00', orderCount: 1 },
    { date: '2024-02-29', salesAmount: '20.00', orderCount: 1 },
    { date: '2024-03-01', salesAmount: '100.00', orderCount: 1 },
  ];
  api.analyticsOverview.summary = {
    ...api.analyticsOverview.summary,
    salesAmount: '50.00',
    orderCount: 2,
    averageOrderAmount: '25.00',
  };
  api.analyticsOverview.comparisonSummary = {
    ...api.analyticsOverview.summary,
    salesAmount: '130.00',
    orderCount: 3,
    averageOrderAmount: '43.33',
  };
  const payments = analyticsFinanceResponse(
    { ...api.analytics, scope },
    new URLSearchParams(),
    false,
    'all',
  ) as CompanyPayments;
  payments.daily = api.analyticsOverview.daily.map((r) => ({
    date: r.date,
    paymentCount: r.orderCount,
    receiptsAmount: r.salesAmount,
  }));
  payments.comparisonDaily = api.analyticsOverview.comparisonDaily.map((r) => ({
    date: r.date,
    paymentCount: r.orderCount,
    receiptsAmount: r.salesAmount,
  }));
  payments.summary = {
    paymentCount: 2,
    receiptsAmount: '50.00',
  };
  payments.comparisonSummary = {
    paymentCount: 3,
    receiptsAmount: '130.00',
  };
  await page.route('**/statistics/company/payments?**', (route) =>
    route.fulfill({ json: payments }),
  );
  await page.goto(
    '/analytics?dateFrom=2025-02-28&dateTo=2025-03-01&comparison=year',
  );
  for (const view of ['orders', 'payments']) {
    const chart = page.locator(
      view === 'orders' ? '.analytics-trend' : '.analytics-cash-chart',
    );
    await chart
      .getByRole('button', {
        name:
          view === 'orders' ? 'Показать таблицу' : 'Показать таблицу платежей',
        exact: true,
      })
      .click();
    const rows = chart.locator('tbody .ant-table-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText(/30,00\s₽/);
    await expect(rows.last()).toContainText(/100,00\s₽/);
    if (view === 'orders') {
      await expect(rows.first()).toContainText('28.02.2024 — 29.02.2024');
      await expect(rows.last()).toContainText('01.03.2024');
    }
    await chart
      .getByRole('button', {
        name: new RegExp(
          `${view === 'orders' ? 'Заказы' : 'Платежи'} за 01.03.2025:`,
        ),
      })
      .focus();
    await expect(chart.getByRole('tooltip')).toContainText(
      'Сравнение: 01.03.2024',
    );
    await expect(chart.getByRole('tooltip')).toContainText(/100,00\s₽/);
    await chart.screenshot({
      path: info.outputPath(`analytics-year-comparison-${view}.png`),
      animations: 'disabled',
    });
  }
});

test('company analytics CSV explains export limits, permission changes and retries without partial files', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}&view=composition`);
  const buyers = page.locator('.analytics-buyers'),
    button = buyers.getByRole('button', { name: 'Экспорт покупателей CSV' });
  await expect(button).toBeEnabled();
  let downloads = 0;
  page.on('download', () => downloads++);
  const path = '/api/v1/statistics/company/buyers.csv';
  api.fail('GET', path, { status: 422, message: 'Too many rows.' });
  await button.click();
  await expect(buyers.getByRole('alert')).toContainText(
    'В экспорте больше 10 000 записей.',
  );
  expect(downloads).toBe(0);
  await buyers.locator('.ant-card-head').screenshot({
    path: info.outputPath('analytics-csv-limit.png'),
    animations: 'disabled',
  });
  api.fail('GET', path, { status: 403, message: 'Forbidden' });
  await button.click();
  await expect(buyers.getByRole('alert')).toContainText(
    'Экспорт доступен только администратору.',
  );
  expect(downloads).toBe(0);
  api.fail('GET', path, { status: 401, message: 'Unauthorized' });
  await button.click();
  await expect(buyers.getByRole('alert')).toContainText(
    'Сессия истекла. Войдите снова.',
  );
  expect(downloads).toBe(0);
  api.fail('GET', path, 'network');
  await button.click();
  await expect(buyers.getByRole('alert')).toContainText(
    'Нет связи с сервером.',
  );
  expect(downloads).toBe(0);
  api.recover('GET', path);
  await readAnalyticsDownload(page, button, info, 'retry-buyers.csv');
  await expect(buyers.getByRole('alert')).toHaveCount(0);
  expect(downloads).toBe(1);
  api.analyticsCompositionMode = 'empty';
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(
    page.getByRole('button', { name: 'Экспорт покупателей CSV' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Экспорт серий матрасов CSV' }),
  ).toBeDisabled();
});
