import type { CompanyOverview } from '../../api/types';
import { formatOrderDate } from '../orders/order-date';

const integer = new Intl.NumberFormat('ru-RU');
// Aggregate amounts can exceed the per-contract input limit of the order form.
export function analyticsKopecks(value: string) {
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = (negative ? value.slice(1) : value).split('.');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return negative ? -amount : amount;
}
function amountString(value: bigint) {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}
export function analyticsMoney(value: string) {
  const kopecks = analyticsKopecks(value);
  const absolute = kopecks < 0n ? -kopecks : kopecks;
  return `${kopecks < 0n ? '−' : ''}${integer.format(absolute / 100n)},${String(absolute % 100n).padStart(2, '0')}\u00a0₽`;
}
export const analyticsCount = (value: number) => integer.format(value);
export const analyticsRange = (from: string, to: string) =>
  from === to
    ? formatOrderDate(from)
    : `${formatOrderDate(from)} — ${formatOrderDate(to)}`;
export function share(amount: string, total: string) {
  const denominator = analyticsKopecks(total);
  if (denominator <= 0n) return '0%';
  const tenths =
    (analyticsKopecks(amount) * 1000n + denominator / 2n) / denominator;
  return `${integer.format(tenths / 10n)},${tenths % 10n}%`;
}
export function analyticsChange(
  current: string | null,
  previous: string | null,
  money: boolean,
) {
  if (current === null || previous === null) return null;
  const scale = (value: string) =>
    money ? analyticsKopecks(value) : BigInt(value);
  const base = scale(previous);
  const difference = scale(current) - base;
  const absolute = difference < 0n ? -difference : difference;
  const signed = `${difference > 0n ? '+' : difference < 0n ? '−' : ''}${money ? analyticsMoney(amountString(absolute)) : integer.format(absolute)}`;
  if (base <= 0n)
    return {
      badge: base === 0n ? 'Нет базы для сравнения' : 'Изменение',
      absolute: signed,
      positive: difference >= 0n,
    };
  const tenths = (absolute * 1000n + base / 2n) / base;
  return {
    badge: `${difference > 0n ? '↑ +' : difference < 0n ? '↓ −' : ''}${integer.format(tenths / 10n)},${tenths % 10n}%`,
    absolute: signed,
    positive: difference >= 0n,
  };
}

export type AnalyticsChartPoint = {
  dateFrom: string;
  dateTo: string;
  label: string;
  salesAmount: string;
  orderCount: number;
  comparisonFrom: string | null;
  comparisonTo: string | null;
  comparisonSalesAmount: string | null;
  comparisonCount: number | null;
  amount: number;
  comparedAmount: number | null;
};
export function analyticsChartPoints(
  data: Pick<CompanyOverview, 'daily' | 'comparisonDaily' | 'scope'>,
  metric: 'amount' | 'count',
): AnalyticsChartPoint[] {
  const resolution =
    data.daily.length <= 62
      ? 'day'
      : data.daily.length <= 183
        ? 'week'
        : 'month';
  const groups: { start: number; rows: CompanyOverview['daily'] }[] = [];
  for (const [index, row] of data.daily.entries()) {
    const last = groups.at(-1);
    const key =
      resolution === 'month'
        ? row.date.slice(0, 7)
        : resolution === 'week'
          ? String(Math.floor(index / 7))
          : row.date;
    const previousKey = last
      ? resolution === 'month'
        ? last.rows[0].date.slice(0, 7)
        : resolution === 'week'
          ? String(Math.floor(last.start / 7))
          : last.rows[0].date
      : null;
    if (last && key === previousKey) last.rows.push(row);
    else groups.push({ start: index, rows: [row] });
  }
  // Calendar alignment keeps March–December in their own months across leap
  // years. A comparison leap day joins February 28; never duplicate its value.
  const comparisonDates =
    data.scope.comparison === 'year'
      ? data.comparisonDaily.map((row) => {
          const mapped = new Date(`${row.date}T00:00:00Z`);
          const month = mapped.getUTCMonth();
          mapped.setUTCFullYear(mapped.getUTCFullYear() + 1);
          if (mapped.getUTCMonth() !== month) mapped.setUTCDate(0);
          return mapped.toISOString().slice(0, 10);
        })
      : null;
  let comparisonEnd = 0;
  return groups.map(({ start, rows }, index) => {
    let compared: CompanyOverview['comparisonDaily'];
    if (comparisonDates) {
      const comparisonStart = comparisonEnd;
      // The first/last bucket also retains clamped endpoint counterparts, e.g.
      // a period starting on February 29 compared with February 28 last year.
      while (
        comparisonEnd < comparisonDates.length &&
        (comparisonDates[comparisonEnd] <= rows.at(-1)!.date ||
          index === groups.length - 1)
      )
        comparisonEnd++;
      compared = data.comparisonDaily.slice(comparisonStart, comparisonEnd);
    } else {
      compared = data.comparisonDaily.slice(start, start + rows.length);
    }
    const salesAmount = amountString(
      rows.reduce((sum, row) => sum + analyticsKopecks(row.salesAmount), 0n),
    );
    const comparisonSalesAmount = compared.length
      ? amountString(
          compared.reduce(
            (sum, row) => sum + analyticsKopecks(row.salesAmount),
            0n,
          ),
        )
      : null;
    const orderCount = rows.reduce((sum, row) => sum + row.orderCount, 0);
    const comparisonCount = compared.length
      ? compared.reduce((sum, row) => sum + row.orderCount, 0)
      : null;
    const dateFrom = rows[0].date;
    return {
      dateFrom,
      dateTo: rows.at(-1)!.date,
      label: new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'UTC',
        year:
          data.scope.period.dateFrom.slice(0, 4) !==
          data.scope.period.dateTo.slice(0, 4)
            ? 'numeric'
            : undefined,
        day: resolution === 'month' ? undefined : 'numeric',
        month: 'short',
      }).format(new Date(`${dateFrom}T00:00:00Z`)),
      salesAmount,
      orderCount,
      comparisonFrom: compared[0]?.date ?? null,
      comparisonTo: compared.at(-1)?.date ?? null,
      comparisonSalesAmount,
      comparisonCount,
      amount: metric === 'amount' ? Number(salesAmount) : orderCount,
      comparedAmount:
        metric === 'amount'
          ? comparisonSalesAmount === null
            ? null
            : Number(comparisonSalesAmount)
          : comparisonCount,
    };
  });
}
