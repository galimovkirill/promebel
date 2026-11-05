import type {
  CompanyAnalyticsFoundation,
  CompanyPaymentDetails,
  CompanyPayments,
  ContractPaymentList,
} from '../../apps/frontend/src/api/types';

const AS_OF = '2026-11-05';
const firstShowroom = '10000000-0000-4000-8000-000000000001';
const archivedShowroom = '10000000-0000-4000-8000-000000000002';
const cents = (v: string) => BigInt(v.replace('.', ''));
const money = (n: bigint) =>
  `${n < 0n ? '-' : ''}${(n < 0n ? -n : n) / 100n}.${String((n < 0n ? -n : n) % 100n).padStart(2, '0')}`;
type Row = CompanyPaymentDetails['data'][number] & {
  showroomId: string;
  creatorId: string;
};
function base(index: number): Row {
  return {
    id: `finance-${index}`,
    orderId: `finance-order-${index}`,
    contractId: `analytics-finance-contract-${index}`,
    number: `ФИН-${index + 1}/Р`,
    date: AS_OF,
    customerName: 'Покупатель Тестовый',
    showroomName: index % 3 === 0 ? 'Архивный салон' : 'Салон на Ленинском',
    creatorName: index < 3 ? 'Администратор Алексей' : 'Иванова Анна Сергеевна',
    showroomId: index % 3 === 0 ? archivedShowroom : firstShowroom,
    creatorId: index < 3 ? '1' : '2',
    amount: '0.00',
    direction: null,
    scheduledAmount: null,
    paidAmount: null,
    daysOverdue: null,
    purpose: null,
  };
}
function cashRows(): Row[] {
  const current = Array.from({ length: 62 }, (_, i) => ({
    ...base(i % 10),
    id: `finance-payment-${i}`,
    date: `2026-10-${String((i % 31) + 1).padStart(2, '0')}`,
    amount:
      i < 57
        ? [0, 1, 8, 9].includes(i)
          ? '295000.00'
          : '240000.00'
        : i === 57
          ? '120000.00'
          : '-295000.00',
    direction: (i < 58 ? 'receipt' : 'refund') as 'receipt' | 'refund',
    purpose: 'Доплата',
  }));
  const prior = Array.from({ length: 32 }, (_, i) => ({
    ...base(i === 30 ? 1 : i % 10),
    id: `finance-prior-${i}`,
    date: new Date(Date.UTC(2026, 7, 31 + (i === 31 ? 30 : i % 31)))
      .toISOString()
      .slice(0, 10),
    amount: i < 30 ? '400000.00' : i === 30 ? '100000.00' : '-100000.00',
    direction: (i < 31 ? 'receipt' : 'refund') as 'receipt' | 'refund',
    purpose: 'Предоплата',
  }));
  return [...current, ...prior];
}
function schedules(): Row[] {
  const overdue = [
    ['2026-11-04', '120000.00', 0],
    ['2026-11-03', '80000.00', 0],
    ['2026-10-29', '100000.00', 1],
    ['2026-10-28', '90000.00', 0],
    ['2026-10-20', '150000.00', 2],
    ['2026-10-06', '60000.00', 3],
    ['2026-09-20', '140000.00', 4],
    ['2026-08-20', '100000.00', 5],
  ] as const;
  const past = overdue.map(([date, amount, order], i) => ({
    ...base(order),
    id: `finance-schedule-old-${i}`,
    date,
    amount,
    scheduledAmount: i === 0 ? '200000.00' : amount,
    paidAmount: i === 0 ? '80000.00' : '0.00',
    daysOverdue: (Date.parse(AS_OF) - Date.parse(date)) / 86400000,
  }));
  const future = [
    '2026-11-05',
    '2026-11-06',
    '2026-11-08',
    '2026-11-10',
    '2026-11-12',
    '2026-11-15',
    '2026-11-20',
    '2026-11-25',
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
  ].map((date, i) => ({
    ...base(i),
    id: `finance-schedule-next-${i}`,
    date,
    amount: '160000.00',
    scheduledAmount: i === 1 ? '200000.00' : '160000.00',
    paidAmount: i === 1 ? '40000.00' : '0.00',
    daysOverdue: 0,
  }));
  return [...past, ...future];
}
const sum = (rows: Row[]) =>
  money(rows.reduce((n, r) => n + cents(r.amount), 0n));
const orderCount = (rows: Row[]) => new Set(rows.map((r) => r.orderId)).size;
function bucket(date: string) {
  const age = (Date.parse(AS_OF) - Date.parse(date)) / 86400000;
  return age <= 7 ? '1-7' : age <= 30 ? '8-30' : age <= 60 ? '31-60' : '61+';
}
export function analyticsFinanceResponse(
  foundation: CompanyAnalyticsFoundation,
  params: URLSearchParams,
  detail: boolean,
  mode: 'cash' | 'all' | null,
): CompanyPayments | CompanyPaymentDetails {
  const matches = (r: Row) =>
    (!foundation.scope.showroomIds.length ||
      foundation.scope.showroomIds.includes(r.showroomId)) &&
    (!foundation.scope.creatorIds.length ||
      foundation.scope.creatorIds.includes(r.creatorId));
  const allCash = mode ? [] : cashRows().filter(matches);
  const schedule = mode === 'all' ? [] : schedules().filter(matches);
  const balances =
    mode === 'all'
      ? []
      : Array.from({ length: 15 }, (_, i) => ({
          ...base(i),
          id: `finance-balance-${i}`,
          date: '2026-06-01',
          amount: i === 14 ? '600000.00' : '480000.00',
        })).filter(matches);
  const period = (rows: Row[], p: typeof foundation.scope.comparisonPeriod) =>
    p ? rows.filter((r) => r.date >= p.dateFrom && r.date <= p.dateTo) : [];
  const cash = period(allCash, foundation.scope.period);
  const previous = period(allCash, foundation.scope.comparisonPeriod);
  const overdue = schedule.filter((r) => r.date < AS_OF),
    dueToday = schedule.filter((r) => r.date === AS_OF),
    upcoming = schedule.filter(
      (r) => r.date >= AS_OF && r.date <= '2026-12-04',
    );
  if (detail) {
    const view = (params.get('view') ??
      'ledger') as CompanyPaymentDetails['view'];
    let rows =
      view === 'ledger'
        ? cash
        : view === 'balance'
          ? balances
          : view === 'overdue'
            ? overdue
            : view === 'dueToday'
              ? dueToday
              : upcoming;
    if (params.get('direction'))
      rows = rows.filter((r) => r.direction === params.get('direction'));
    if (params.get('bucket'))
      rows = rows.filter((r) => bucket(r.date) === params.get('bucket'));
    if (params.get('dueDate'))
      rows = rows.filter((r) => r.date === params.get('dueDate'));
    rows = [...rows].sort((a, b) =>
      view === 'ledger'
        ? b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
        : a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    );
    const page = Number(params.get('page') ?? 1),
      pageSize = Number(params.get('pageSize') ?? 25);
    return {
      scope: foundation.scope,
      view,
      asOfDate: AS_OF,
      total: rows.length,
      totalAmount: sum(rows),
      page,
      pageSize,
      data: rows
        .slice((page - 1) * pageSize, page * pageSize)
        .map(({ showroomId: _s, creatorId: _c, ...r }) => r),
    };
  }
  const summary = (rows: Row[]) => {
    const receiptsAmount = sum(rows.filter((r) => r.direction === 'receipt')),
      refundsAmount = money(
        -rows
          .filter((r) => r.direction === 'refund')
          .reduce((n, r) => n + cents(r.amount), 0n),
      );
    return {
      paymentCount: rows.length,
      receiptsAmount,
      refundsAmount,
      netReceiptsAmount: sum(rows),
    };
  };
  const daily = (rows: Row[], p: typeof foundation.scope.comparisonPeriod) =>
    p
      ? Array.from(
          {
            length:
              (Date.parse(p.dateTo) - Date.parse(p.dateFrom)) / 86400000 + 1,
          },
          (_, i) => {
            const date = new Date(Date.parse(p.dateFrom) + i * 86400000)
              .toISOString()
              .slice(0, 10);
            return { date, ...summary(rows.filter((r) => r.date === date)) };
          },
        )
      : [];
  return {
    ...foundation,
    summary: summary(cash),
    comparisonSummary: foundation.scope.comparisonPeriod
      ? summary(previous)
      : null,
    daily: daily(cash, foundation.scope.period),
    comparisonDaily: daily(previous, foundation.scope.comparisonPeriod),
    exposure: {
      asOfDate: AS_OF,
      balanceAmount: sum(balances),
      balanceOrderCount: orderCount(balances),
      overdueAmount: sum(overdue),
      overdueOrderCount: orderCount(overdue),
      dueTodayAmount: sum(dueToday),
      dueTodayOrderCount: orderCount(dueToday),
      upcomingAmount: sum(upcoming),
      upcomingOrderCount: orderCount(upcoming),
      installmentPlanCount: mode === 'all' ? 0 : 13,
      withoutSchedule: mode === 'all' ? 0 : 1,
      overpaidContractCount: 0,
    },
    aging: (['1-7', '8-30', '31-60', '61+'] as const).map((key) => {
      const rows = overdue.filter((r) => bucket(r.date) === key);
      return {
        bucket: key,
        amount: sum(rows),
        orderCount: orderCount(rows),
        itemCount: rows.length,
      };
    }),
    upcomingDaily: Array.from({ length: 30 }, (_, i) => {
      const date = new Date(Date.parse(AS_OF) + i * 86400000)
        .toISOString()
        .slice(0, 10);
      const rows = upcoming.filter((r) => r.date === date);
      return { date, amount: sum(rows), orderCount: orderCount(rows) };
    }),
  };
}
export function analyticsFinanceHistory(
  contractId: string,
): ContractPaymentList {
  const rows = cashRows().filter((r) => r.contractId === contractId);
  return {
    paidAmount: sum(rows),
    data: rows.map((r) => ({
      id: r.id,
      contractId,
      amount: money(cents(r.amount) < 0n ? -cents(r.amount) : cents(r.amount)),
      direction: r.direction!,
      receivedAt: `${r.date}T12:00:00.000Z`,
      method: 'Безналичные',
      purpose: r.purpose,
      installmentDueDate: null,
      reversesId:
        r.direction === 'refund'
          ? r.id === 'finance-prior-31'
            ? 'finance-prior-30'
            : `finance-payment-${Number(r.id.split('-').at(-1)) % 10}`
          : null,
      recordedById: r.creatorId,
      recordedBy: {
        id: r.creatorId,
        name: r.creatorName,
        role: r.creatorId === '1' ? 'admin' : 'designer',
      },
      createdAt: `${r.date}T12:00:00.000Z`,
    })),
  };
}
