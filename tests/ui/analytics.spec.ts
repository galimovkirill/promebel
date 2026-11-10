import { readFile } from 'node:fs/promises';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { test, expect, fixtureShowroom } from './fixtures';

const period = 'dateFrom=2026-10-01&dateTo=2026-10-31&comparison=previous';

function showroomRows(page: Page, info: TestInfo) {
  return page.locator(
    info.project.name === 'mobile'
      ? '.analytics-team-showrooms .ant-list-item'
      : '.analytics-team-showrooms tbody tr.ant-table-row',
  );
}
async function sortShowroomsByCount(page: Page, info: TestInfo) {
  const showrooms = page.locator('.analytics-team-showrooms');
  if (info.project.name === 'mobile') {
    const sort = showrooms.getByRole('combobox', {
      name: 'Сортировка салонов',
    });
    await sort.press('ArrowDown');
    await expect(sort).toHaveAttribute('aria-expanded', 'true');
    await page
      .locator('.ant-select-dropdown:visible')
      .getByText('Заказов: по возрастанию', { exact: true })
      .click();
  } else {
    await showrooms
      .getByRole('columnheader', { name: 'Заказов', exact: true })
      .click();
  }
}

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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
  ).toHaveCount(0);
  await expect(page.locator('.analytics-team-creators')).toBeVisible();
  await expect(page.locator('.analytics-payment-current')).toBeVisible();
  await expect(page.locator('.analytics-buyer-segments')).toBeVisible();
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
  ).toBeVisible();
  expect(page.url()).toBe(appliedUrl);
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  await expect(
    page
      .locator('.ant-select-selection-item')
      .filter({ hasText: 'Иванова А. С.' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Сбросить и применить', exact: true })
    .click();
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .not.toContain('showroomIds=');
  await page.goBack();
  await expect(page).toHaveURL(appliedUrl);
  await expect(
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
  await page
    .getByRole('button', { name: 'Сбросить и применить', exact: true })
    .click();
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
  await expect(
    page.getByRole('region', { name: 'Обзор', exact: true }).getByRole('alert'),
  ).toContainText('Не удалось загрузить данные аналитики');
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
    page.getByText('Нет суммы для разбивки по видам договоров', {
      exact: true,
    }),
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
  await expect(
    page.getByRole('region', { name: 'Обзор', exact: true }).getByRole('alert'),
  ).toContainText('Показаны ранее загруженные данные');
  await expect(
    page.getByText('Нет суммы для разбивки по видам договоров', {
      exact: true,
    }),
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
  ).toBeVisible();
  await openFilters();
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('button', { name: 'Сбросить и применить', exact: true })
    .click();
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

test('company analytics all-time preset preserves drafts, sections, details, exports and reset', async ({
  page,
  api,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-11-05T09:00:00Z'));
  api.analytics.scope.period = { dateFrom: '2024-01-01', dateTo: '2026-11-05' };
  await page.goto('/analytics');
  await expect(
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
    .locator('.analytics-mix')
    .first()
    .screenshot({
      path: info.outputPath('analytics-all-time-mix.png'),
      animations: 'disabled',
    });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
  for (const queries of [
    api.analyticsTeamQueries,
    api.analyticsPaymentsQueries,
    api.analyticsCompositionQueries,
  ]) {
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
  await page
    .getByRole('button', { name: 'Сбросить и применить', exact: true })
    .click();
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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

test('company analytics overview supports contract-kind details', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await expect(
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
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
    page.getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel('Загрузка показателей салонов', { exact: true }),
  ).toBeVisible();
  release();
  const section = page.getByRole('region', {
    name: 'Салоны и сотрудники',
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
  await section.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(
    section.getByRole('heading', { name: 'Показатели салонов', exact: true }),
  ).toBeVisible();
  await expect(showroomRows(page, info)).toHaveCount(3);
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
  await expect(showroomRows(page, info)).toHaveCount(4);
  await expect(showrooms).toContainText('Салон без заказов');
  await expect(showrooms).toContainText('Архив');
  await expect(showrooms).toContainText('Без салона');
  await expect(showroomRows(page, info).first()).toContainText(
    /9\s690\s000,00\s₽/,
  );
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
  await page.locator('.analytics-team').scrollIntoViewIfNeeded();
  await expect(page).not.toHaveURL(/view=/);
  await expect(
    page.getByRole('heading', { name: 'Показатели салонов', exact: true }),
  ).toBeVisible();
  const creators = page.locator('.analytics-team-creators').first();
  await expect(creators).toContainText('Администратор Алексей');
  await creators
    .getByRole('button', { name: 'Следующая страница', exact: true })
    .click();
  await expect(creators).toContainText('Сотрудник Без заказов');
  await creators
    .getByRole('button', { name: 'Предыдущая страница', exact: true })
    .click();
  await page.locator('.analytics-kpis').scrollIntoViewIfNeeded();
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
  await page.locator('.analytics-team').scrollIntoViewIfNeeded();
  await page.locator('.analytics-kpis').scrollIntoViewIfNeeded();
  await expect(page).not.toHaveURL(/view=team/);
  await page.reload();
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
  await expect(showroomRows(page, info)).toHaveCount(2);
  const creators = page.locator('.analytics-team-creators');
  await expect(page.locator('.analytics-team-showrooms')).not.toContainText(
    'Изменение суммы',
  );
  await sortShowroomsByCount(page, info);
  await expect(showroomRows(page, info).first()).toContainText(
    fixtureShowroom.name,
  );
  await page.locator('.analytics-team').scrollIntoViewIfNeeded();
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
  await page.locator('.analytics-kpis').scrollIntoViewIfNeeded();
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
  await expect(
    page
      .getByRole('region', { name: 'Салоны и сотрудники', exact: true })
      .getByRole('alert'),
  ).toContainText('Не удалось загрузить показатели салонов и сотрудников');
  api.recover('GET', '/api/v1/statistics/company/team');
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Вклад сотрудников в общие результаты' }),
  ).toBeVisible();
  await page.locator('.analytics-kpis').scrollIntoViewIfNeeded();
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
  await expect(showroomRows(page, info)).toHaveCount(2);
  await expect(page.locator('.analytics-team-showrooms')).toContainText('0,00');
  await page.screenshot({
    path: info.outputPath('analytics-showrooms-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.locator('.analytics-team').scrollIntoViewIfNeeded();
  await expect(
    page
      .getByRole('region', { name: 'Салоны и сотрудники', exact: true })
      .getByRole('alert'),
  ).toContainText('Нет заказов за выбранный период');
  await expect(page.locator('.analytics-team-creators')).toContainText(
    'Администратор Алексей',
  );
  await page.screenshot({
    path: info.outputPath('analytics-team-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics combines all sections with shared filters and independent retries', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/payments', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(
    `/analytics?${period}&creatorIds=2&showroomIds=${fixtureShowroom.id}&view=payments`,
  );
  await expect(page).not.toHaveURL(/view=/);
  await expect(
    page.getByRole('navigation', { name: 'Разделы аналитики' }),
  ).toHaveCount(0);
  await expect(page.locator('.analytics-kpis')).toBeVisible();
  await expect(page.locator('.analytics-mix')).toBeVisible();
  await expect(page.locator('.analytics-team-showrooms')).toBeVisible();
  await expect(page.locator('.analytics-team-creators')).toBeVisible();
  await expect(page.locator('.analytics-buyer-segments')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Динамика оформленных заказов' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Динамика платежей', exact: true }),
  ).toHaveCount(0);
  const installments = page.getByRole('region', {
    name: 'Рассрочки',
    exact: true,
  });
  await expect(installments.getByRole('alert')).toContainText(
    'Не удалось загрузить данные рассрочек',
  );
  for (const queries of [
    api.analyticsQueries,
    api.analyticsTeamQueries,
    api.analyticsCompositionQueries,
  ]) {
    expect(queries).toHaveLength(1);
    expect(queries[0]).toContain('creatorIds=2');
    expect(queries[0]).toContain(`showroomIds=${fixtureShowroom.id}`);
    expect(queries[0]).toContain(period);
  }
  api.recover('GET', '/api/v1/statistics/company/payments');
  await installments
    .getByRole('button', { name: 'Повторить', exact: true })
    .click();
  await expect(
    installments.locator('.analytics-payment-current'),
  ).toBeVisible();
  expect(api.analyticsPaymentsQueries.at(-1)).toContain('creatorIds=2');
  expect(api.analyticsPaymentsQueries.at(-1)).toContain(
    `showroomIds=${fixtureShowroom.id}`,
  );
  expect(api.analyticsQueries).toHaveLength(1);
  expect(api.analyticsTeamQueries).toHaveLength(1);
  expect(api.analyticsCompositionQueries).toHaveLength(1);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({
    path: info.outputPath('analytics-combined.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics payments show overdue totals and actual current-month schedule balances', async ({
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
  await expect(page.getByText('Требует внимания', { exact: true })).toHaveCount(
    0,
  );
  await page
    .locator('.analytics-payment-exposure')
    .getByRole('button', { name: /Просроченные рассрочки/ })
    .click();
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
  await expect(page.locator('.analytics-payment-month')).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('analytics-current-month-card.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics payments recover summary, detail and history errors without showing false zeros', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/payments', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}&view=payments`);
  await expect(
    page
      .getByRole('region', { name: 'Рассрочки', exact: true })
      .getByRole('alert'),
  ).toContainText('Не удалось загрузить данные рассрочек');
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/payments');
  api.fail('GET', '/api/v1/statistics/company/payment-details', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await page
    .locator('.analytics-payment-exposure')
    .getByRole('button', { name: /Остаток к оплате на текущий месяц/ })
    .click();
  const ledger = page.getByRole('dialog', {
    name: 'Остаток к оплате на текущий месяц',
    exact: true,
  });
  await expect(ledger.getByRole('alert')).toContainText(
    'Не удалось загрузить список платежей',
  );
  await expect(page.locator('.analytics-payment-current')).toBeVisible();
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/payment-details');
  await ledger.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(ledger.locator('.analytics-detail-total')).toContainText(
    'Записей: 10',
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
    page
      .locator('.analytics-payment-exposure')
      .getByRole('button', { name: /Просроченные рассрочки/ }),
  ).toContainText('Заказов: 0');
  await expect(page.locator('.analytics-cash-chart')).toHaveCount(0);
  await expect(page.locator('.analytics-payment-month')).toHaveCount(0);
  await expect(
    page.locator('.analytics-payment-exposure').getByRole('button', {
      name: /Остаток к оплате на текущий месяц/,
    }),
  ).toContainText(/0,00\s₽/);
  await expect(page.locator('.analytics-payment-ledger')).toHaveCount(0);
  await expect(page.locator('.analytics-cash-kpis')).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('analytics-payments-empty.png'),
    fullPage: true,
    animations: 'disabled',
  });
  expect(api.analyticsPaymentsQueries.at(-1)).toContain(
    `showroomIds=${fixtureShowroom.id}`,
  );
  expect(api.analyticsPaymentsQueries.at(-1)).toContain('creatorIds=2');
  await page.locator('.analytics-kpis').scrollIntoViewIfNeeded();
  await expect(page).toHaveURL(/creatorIds=2/);
  await expect(page).toHaveURL(new RegExp(`showroomIds=${fixtureShowroom.id}`));
  await expect(page.locator('.analytics-mix')).toBeVisible();
  await expect(page.locator('.analytics-cash-chart')).toHaveCount(0);
});

test('company analytics composition reconciles buyers and unknown mattress quantities', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}`);
  await page.locator('.analytics-composition').scrollIntoViewIfNeeded();
  await expect(page).not.toHaveURL(/view=/);
  await expect(page.locator('.analytics-composition-kpis')).toHaveCount(0);
  await expect(page.locator('.analytics-buyer-types')).toContainText(
    '5 · 17,2%',
  );
  await expect(
    page
      .locator('.analytics-composition')
      .getByRole('heading', { name: 'Состав суммы заказов', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Экспорт состава заказов CSV' }),
  ).toHaveCount(0);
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
  await expect(
    page.getByRole('heading', { name: 'Покупатели за период', exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('analytics-composition.png'),
    fullPage: true,
    animations: 'disabled',
  });
  const mattress = page.locator('.analytics-mattress-series');
  const unknown = mattress
    .locator(
      info.project.name === 'mobile'
        ? '.ant-list-item'
        : 'tbody tr.ant-table-row',
    )
    .filter({ hasText: 'Серия не указана' });
  await expect(unknown).toContainText('Неизвестно');
  if (info.project.name === 'mobile')
    await unknown.getByText('Другие показатели', { exact: true }).click();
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
});

test('company analytics composition omits service details and reconciliation warnings', async ({
  page,
  api,
}, info) => {
  api.analyticsCompositionMode = 'mismatch';
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(page.locator('.analytics-mattress-series')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Услуги в деталях', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Экспорт услуг CSV' }),
  ).toHaveCount(0);
  await expect(page.locator('.analytics-service-mismatch')).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath('analytics-composition-without-services.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('company analytics composition retries failed summary reads and distinguishes empty data from unknown quantities', async ({
  page,
  api,
}, info) => {
  api.fail('GET', '/api/v1/statistics/company/composition', {
    status: 500,
    message: 'Database unavailable.',
  });
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(
    page
      .getByRole('region', { name: 'Клиенты и состав', exact: true })
      .getByRole('alert'),
  ).toContainText('Не удалось загрузить данные клиентов и состава');
  await expect(page.locator('.analytics-composition-kpis')).toHaveCount(0);
  api.recover('GET', '/api/v1/statistics/company/composition');
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(page.locator('.analytics-buyer-segments')).toBeVisible();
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
  await expect(page.locator('.analytics-buyers')).toHaveCount(0);
  await expect(page.locator('.analytics-composition-kpis')).toHaveCount(0);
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

test('company analytics CSV downloads complete orders beyond the current page and current-month payments', async ({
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
  await page.locator('.analytics-payments').scrollIntoViewIfNeeded();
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

test('company analytics CSV retains showroom sorting, creator search and mattress series', async ({
  page,
  api,
}, info) => {
  await page.goto(
    `/analytics?${period}&showroomIds=${fixtureShowroom.id}&showroomIds=10000000-0000-4000-8000-000000000002&creatorIds=2`,
  );
  const showrooms = page.locator('.analytics-team-showrooms');
  await sortShowroomsByCount(page, info);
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
  await page.locator('.analytics-team').scrollIntoViewIfNeeded();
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
  await expect(page.locator('.analytics-buyer-segments')).toBeVisible();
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
  await page.locator('.analytics-mattress-series').screenshot({
    path: info.outputPath('analytics-csv-composition-control.png'),
    animations: 'disabled',
  });
});

test('company analytics CSV explains export limits, permission changes and retries without partial files', async ({
  page,
  api,
}, info) => {
  await page.goto(`/analytics?${period}&view=composition`);
  const card = page.locator('.analytics-mattress-series'),
    button = card.getByRole('button', { name: 'Экспорт серий матрасов CSV' });
  await expect(button).toBeEnabled();
  let downloads = 0;
  page.on('download', () => downloads++);
  const path = '/api/v1/statistics/company/composition.csv';
  api.fail('GET', path, { status: 422, message: 'Too many rows.' });
  await button.click();
  await expect(card.getByRole('alert')).toContainText(
    'В экспорте больше 10 000 записей.',
  );
  expect(downloads).toBe(0);
  await card.locator('.ant-card-head').screenshot({
    path: info.outputPath('analytics-csv-limit.png'),
    animations: 'disabled',
  });
  api.fail('GET', path, { status: 403, message: 'Forbidden' });
  await button.click();
  await expect(card.getByRole('alert')).toContainText(
    'Экспорт доступен только администратору.',
  );
  expect(downloads).toBe(0);
  api.fail('GET', path, { status: 401, message: 'Unauthorized' });
  await button.click();
  await expect(card.getByRole('alert')).toContainText(
    'Сессия истекла. Войдите снова.',
  );
  expect(downloads).toBe(0);
  api.fail('GET', path, 'network');
  await button.click();
  await expect(card.getByRole('alert')).toContainText('Нет связи с сервером.');
  expect(downloads).toBe(0);
  api.recover('GET', path);
  await readAnalyticsDownload(page, button, info, 'retry-mattresses.csv');
  await expect(card.getByRole('alert')).toHaveCount(0);
  expect(downloads).toBe(1);
  api.analyticsCompositionMode = 'empty';
  await page.goto(`/analytics?${period}&view=composition`);
  await expect(
    page.getByRole('button', { name: 'Экспорт серий матрасов CSV' }),
  ).toBeDisabled();
});

test('company analytics UX keeps applied filters visible and drafts explicit', async ({
  page,
  api,
}, info) => {
  await page.goto(
    `/analytics?${period}&showroomIds=${fixtureShowroom.id}&creatorIds=2`,
  );
  const summary = page.getByRole('region', {
    name: 'Применённые фильтры',
    exact: true,
  });
  await expect(summary).toContainText('Период: 01.10.2026 — 31.10.2026');
  await expect(summary).toContainText(fixtureShowroom.name);
  await expect(summary).toContainText('Иванова А. С.');
  await expect(page.locator('.analytics-team-showrooms')).toBeVisible();
  await expect(page.locator('.analytics-payment-current')).toBeVisible();
  await expect(page.locator('.analytics-buyer-segments')).toBeVisible();
  const before = [
    api.analyticsQueries.length,
    api.analyticsTeamQueries.length,
    api.analyticsPaymentsQueries.length,
    api.analyticsCompositionQueries.length,
  ];
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  const form = page.locator(
    '#analytics-filters form, .analytics-filter-drawer form',
  );
  await expect(form.getByRole('status')).toHaveText('Фильтры применены');
  await form.getByRole('button', { name: 'За все время', exact: true }).click();
  await expect(form.getByRole('status')).toHaveText(
    'Есть неприменённые изменения',
  );
  await expect(summary).toContainText('Период: 01.10.2026 — 31.10.2026');
  expect([
    api.analyticsQueries.length,
    api.analyticsTeamQueries.length,
    api.analyticsPaymentsQueries.length,
    api.analyticsCompositionQueries.length,
  ]).toEqual(before);
  await form.screenshot({
    path: info.outputPath('analytics-ux-draft.png'),
    animations: 'disabled',
  });
  await form.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(summary).toContainText('Период: За всё время');
  await expect
    .poll(() => api.analyticsQueries.at(-1))
    .toContain('allTime=true');
  if (info.project.name === 'mobile')
    await page.getByRole('button', { name: /^Фильтры/ }).click();
  await expect(form.getByRole('status')).toHaveText('Фильтры применены');
  await form
    .getByRole('button', { name: 'Сбросить и применить', exact: true })
    .click();
  await expect(summary).toContainText('Салоны: все');
  await expect(summary).toContainText('Создатели: все');
  await expect(page).not.toHaveURL(/allTime|showroomIds|creatorIds/);
});

test('company analytics UX sticky links reach sections and keep filters accessible', async ({
  page,
}, info) => {
  await page.goto(`/analytics?${period}`);
  const nav = page.getByRole('navigation', { name: 'Навигация по аналитике' });
  await expect(
    page.locator('#analytics-composition .analytics-mattress-series'),
  ).toBeVisible();
  for (const [name, id] of [
    ['Рассрочки', 'payments'],
    ['Клиенты', 'composition'],
    ['Сотрудники', 'team'],
    ['Салоны', 'showrooms'],
    ['Показатели', 'overview'],
  ]) {
    await nav.getByRole('link', { name, exact: true }).click();
    const target = page.locator(`#analytics-${id}`);
    await expect(target).toBeFocused();
    await expect
      .poll(async () => {
        const [bar, section] = await Promise.all([
          nav.boundingBox(),
          target.boundingBox(),
        ]);
        return Boolean(
          bar &&
          section &&
          bar.y >= 0 &&
          section.y >= bar.y + bar.height - 1 &&
          section.y < 400,
        );
      })
      .toBe(true);
    await expect(page).toHaveURL(new RegExp(`#analytics-${id}$`));
  }
  await nav.getByRole('link', { name: 'Рассрочки', exact: true }).click();
  await expect(page.locator('.analytics-payment-current')).toContainText(
    'Период выше не ограничивает эти суммы',
  );
  await page.screenshot({
    path: info.outputPath('analytics-ux-sticky.png'),
    animations: 'disabled',
  });
  await nav
    .getByRole('button', { name: 'Изменить фильтры', exact: true })
    .click();
  if (info.project.name === 'mobile')
    await expect(
      page.getByRole('dialog', { name: 'Фильтры аналитики' }),
    ).toBeVisible();
  else
    await expect(
      page
        .getByRole('textbox', { name: 'Период аналитики', exact: true })
        .first(),
    ).toBeFocused();
});

test('company analytics UX mobile records expose money and retain secondary metrics', async ({
  page,
}, info) => {
  await page.goto(`/analytics?${period}`);
  if (info.project.name === 'mobile') {
    const showrooms = page.locator('.analytics-team-showrooms');
    const record = showrooms
      .locator('.ant-list-item')
      .filter({ hasText: fixtureShowroom.name });
    await expect(record.locator('strong').first()).toHaveText(
      /9\s690\s000,00\s₽/,
    );
    await record.getByText('Другие показатели', { exact: true }).click();
    await expect(record.getByText(/Средний чек:/)).toBeVisible();
    await expect(record.getByText(/Доля суммы:/)).toBeVisible();
    await record.evaluate((element) =>
      element.scrollIntoView({ block: 'center' }),
    );
    await record.screenshot({
      path: info.outputPath('analytics-ux-showrooms.png'),
      animations: 'disabled',
    });
    const series = page
      .locator('.analytics-mattress-series .ant-list-item')
      .filter({ hasText: 'Серия не указана' });
    await expect(series.locator('strong')).toHaveText(/160\s000,00\s₽/);
    await expect(series).toContainText('Количество, шт.: Неизвестно');
    await series.getByText('Другие показатели', { exact: true }).click();
    await expect(
      series.getByText('Средняя цена за шт.: —', { exact: true }),
    ).toBeVisible();
    await series.evaluate((element) =>
      element.scrollIntoView({ block: 'center' }),
    );
    await series.screenshot({
      path: info.outputPath('analytics-ux-mattress.png'),
      animations: 'disabled',
    });
  } else {
    await expect(
      page
        .locator('.analytics-team-showrooms')
        .getByRole('columnheader', { name: 'Сумма заказов', exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator('.analytics-mattress-series')
        .getByRole('columnheader', { name: 'Сумма', exact: true }),
    ).toBeVisible();
  }
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
});
