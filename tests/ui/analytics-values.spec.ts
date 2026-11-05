import { test, expect } from '@playwright/test';
import {
  analyticsChartPoints,
  analyticsKopecks,
} from '../../apps/frontend/src/features/analytics/analytics-values';

function days(from: string, to: string) {
  return Array.from(
    { length: (Date.parse(to) - Date.parse(from)) / 86400000 + 1 },
    (_, i) =>
      new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10),
  );
}

test('company analytics chart values preserve calendar comparisons across leap years', async () => {
  for (const [from, to, previousFrom, previousTo] of [
    ['2025-02-28', '2025-03-01', '2024-02-28', '2024-03-01'],
    ['2024-02-28', '2024-03-01', '2023-02-28', '2023-03-01'],
    ['2024-02-29', '2024-03-01', '2023-02-28', '2023-03-01'],
    ['2025-01-01', '2025-04-01', '2024-01-01', '2024-04-01'],
    ['2024-01-01', '2024-04-01', '2023-01-01', '2023-04-01'],
    ['2025-01-01', '2025-12-31', '2024-01-01', '2024-12-31'],
    ['2024-01-01', '2024-12-31', '2023-01-01', '2023-12-31'],
    ['2026-02-28', '2026-03-01', '2025-02-28', '2025-03-01'],
  ]) {
    await test.step(`${from}–${to}`, async () => {
      const currentDates = days(from, to),
        previousDates = days(previousFrom, previousTo);
      const data = {
        scope: {
          period: { dateFrom: from, dateTo: to },
          comparison: 'year' as const,
          comparisonPeriod: { dateFrom: previousFrom, dateTo: previousTo },
          showroomIds: [],
          creatorIds: [],
        },
        daily: currentDates.map((date) => ({
          date,
          salesAmount: '1.01',
          orderCount: 1,
        })),
        comparisonDaily: previousDates.map((date, i) => ({
          date,
          salesAmount:
            i === previousDates.length - 1 ? '9007199254740993.25' : '-0.01',
          orderCount: i + 1,
        })),
      };
      for (const metric of ['amount', 'count'] as const) {
        const points = analyticsChartPoints(data, metric);
        expect(
          points.reduce(
            (n, p) => n + analyticsKopecks(p.comparisonSalesAmount ?? '0.00'),
            0n,
          ),
        ).toBe(
          data.comparisonDaily.reduce(
            (n, r) => n + analyticsKopecks(r.salesAmount),
            0n,
          ),
        );
        expect(points.reduce((n, p) => n + (p.comparisonCount ?? 0), 0)).toBe(
          data.comparisonDaily.reduce((n, r) => n + r.orderCount, 0),
        );
        expect(points.reduce((n, p) => n + p.orderCount, 0)).toBe(
          currentDates.length,
        );
        const represented = points.flatMap((p) =>
          p.comparisonFrom && p.comparisonTo
            ? days(p.comparisonFrom, p.comparisonTo)
            : [],
        );
        expect(represented).toEqual(previousDates);
        if (currentDates.length <= 62) {
          const march = points.find(
            (p) => p.dateFrom === `${from.slice(0, 4)}-03-01`,
          );
          expect(march?.comparisonFrom).toBe(
            `${previousFrom.slice(0, 4)}-03-01`,
          );
        } else if (currentDates.length > 183) {
          const march = points.find(
            (p) => p.dateFrom === `${from.slice(0, 4)}-03-01`,
          );
          expect(march?.comparisonFrom).toBe(
            `${previousFrom.slice(0, 4)}-03-01`,
          );
          expect(march?.comparisonTo).toBe(`${previousFrom.slice(0, 4)}-03-31`);
        }
      }
    });
  }
});

test('company analytics chart values retain previous-period and disabled comparisons', () => {
  const data = {
    scope: {
      comparison: 'previous' as const,
      period: { dateFrom: '2025-03-01', dateTo: '2025-03-02' },
      comparisonPeriod: { dateFrom: '2025-02-27', dateTo: '2025-02-28' },
      showroomIds: [],
      creatorIds: [],
    },
    daily: days('2025-03-01', '2025-03-02').map((date) => ({
      date,
      salesAmount: '1.00',
      orderCount: 1,
    })),
    comparisonDaily: days('2025-02-27', '2025-02-28').map((date) => ({
      date,
      salesAmount: '2.00',
      orderCount: 2,
    })),
  };
  expect(
    analyticsChartPoints(data, 'amount').map((p) => p.comparisonFrom),
  ).toEqual(['2025-02-27', '2025-02-28']);
  const disabled = analyticsChartPoints(
    {
      ...data,
      scope: {
        ...data.scope,
        comparison: 'none' as const,
        comparisonPeriod: null,
      },
      comparisonDaily: [],
    },
    'amount',
  );
  expect(
    disabled.every(
      (p) => p.comparisonSalesAmount === null && p.comparisonCount === null,
    ),
  ).toBe(true);
});
