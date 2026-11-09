import type {
  CompanyAnalyticsContext,
  CompanyComposition,
  CompanyBuyers,
  CompanyDetails,
} from '../../apps/frontend/src/api/types';
const firstShowroom = '10000000-0000-4000-8000-000000000001';
const secondShowroom = '10000000-0000-4000-8000-000000000002';
const cents = (v: string) => BigInt(v.replace('.', ''));
const money = (n: bigint) =>
  `${n < 0n ? '-' : ''}${(n < 0n ? -n : n) / 100n}.${String((n < 0n ? -n : n) % 100n).padStart(2, '0')}`;
const average = (n: bigint, count: number) =>
  count ? money((n + BigInt(Math.floor(count / 2))) / BigInt(count)) : null;
type Kind = 'furniture' | 'mattress' | 'services';
type Service = 'delivery' | 'assembly' | 'lifting' | 'other';
type Mode = 'normal' | 'empty' | 'mismatch';
type Row = {
  id: string;
  date: string;
  showroomId: string | null;
  creatorId: string;
  customerId: string | null;
  amount: string;
  productType: 'cabinetFurniture' | 'bed' | null;
  mix: Record<Kind, string>;
  lines: Record<Service, string>;
  series: string | null;
  quantity: number | null;
};
const customerId = (i: number) =>
  `30000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const customer = (id: string) => {
  const i = Number(id.slice(-12)) - 1;
  return {
    id,
    name:
      i >= 24
        ? `ООО «Мебель ${i + 1}»`
        : ([
            'Петрова Анна Сергеевна',
            'Соколова Мария Андреевна',
            'Кузнецов Иван Сергеевич',
          ][i] ?? `Покупатель ${String(i + 1).padStart(2, '0')}`),
    type: i >= 24 ? ('legalEntity' as const) : ('individual' as const),
  };
};
function orders(mode: Mode): Row[] {
  if (mode === 'empty') return [];
  const current = Array.from({ length: 62 }, (_, i) => {
    const amount =
      i < 31
        ? '300000.00'
        : i === 31
          ? '500000.00'
          : i < 57
            ? '280000.00'
            : i === 57
              ? '400000.00'
              : i < 61
                ? '300000.00'
                : '360000.00';
    const mattress =
      i < 4
        ? '100000.00'
        : i < 8
          ? '150000.00'
          : i === 8
            ? '160000.00'
            : '0.00';
    const services = i < 10 ? '0.00' : i === 61 ? '60000.00' : '40000.00';
    const lines = {
      delivery: i < 10 ? '0.00' : i === 61 ? '30000.00' : '20000.00',
      assembly: i < 10 ? '0.00' : i === 61 ? '22500.00' : '15000.00',
      lifting: i < 10 ? '0.00' : i === 61 ? '7500.00' : '5000.00',
      other: '0.00',
    };
    if (mode === 'mismatch' && i === 10) lines.other = '100000.00';
    return {
      id: `analytics-order-${i + 1}`,
      date: `2026-10-${String((i % 31) + 1).padStart(2, '0')}`,
      showroomId: i < 32 ? firstShowroom : i < 58 ? secondShowroom : null,
      creatorId: i < 8 ? '1' : '2',
      customerId: i < 58 ? customerId(i % 29) : null,
      amount: money(cents(amount) - cents(lines.lifting)),
      productType:
        i === 0
          ? null
          : i % 2 === 0
            ? ('cabinetFurniture' as const)
            : ('bed' as const),
      mix: {
        furniture: money(cents(amount) - cents(mattress) - cents(services)),
        mattress,
        services: money(cents(services) - cents(lines.lifting)),
      },
      lines,
      series: i < 4 ? 'Комфорт' : i < 8 ? 'Премиум' : null,
      quantity: i < 4 ? 2 : i < 8 ? 3 : null,
    };
  });
  const history = Array.from({ length: 29 }, (_, i) => i)
    .filter((i) => i % 3 === 0)
    .flatMap((i) =>
      ['2025-06-15', '2026-09-15'].map((date, n) => ({
        ...current[i],
        id: `history-${i}-${n}`,
        date,
        showroomId: secondShowroom,
        creatorId: '1',
        amount: '99000.00',
        mix: { furniture: '90000.00', mattress: '0.00', services: '9000.00' },
        lines: {
          delivery: '5000.00',
          assembly: '4000.00',
          lifting: '1000.00',
          other: '0.00',
        },
        quantity: null,
        series: null,
      })),
    );
  return [...current, ...history];
}
export function analyticsCompositionFixture(
  foundation: CompanyAnalyticsContext,
  params: URLSearchParams,
  view: 'composition' | 'buyers' | 'details',
  mode: Mode,
): CompanyComposition | CompanyBuyers | CompanyDetails {
  const all = orders(mode);
  const matches = (r: Row) =>
    (!foundation.scope.showroomIds.length ||
      foundation.scope.showroomIds.includes(r.showroomId ?? 'unassigned')) &&
    (!foundation.scope.creatorIds.length ||
      foundation.scope.creatorIds.includes(r.creatorId));
  const period = (p: typeof foundation.scope.comparisonPeriod) =>
    p
      ? all.filter(
          (r) => matches(r) && r.date >= p.dateFrom && r.date <= p.dateTo,
        )
      : [];
  const current = period(foundation.scope.period);
  const sum = (rows: Row[], field?: (r: Row) => string) =>
    rows.reduce((n, r) => n + cents(field ? field(r) : r.amount), 0n);
  const buyers = (rows: Row[], from: string): CompanyBuyers['data'] =>
    [
      ...new Set(
        rows.map((r) => r.customerId).filter((id): id is string => !!id),
      ),
    ]
      .map((id) => {
        const own = rows.filter((r) => r.customerId === id),
          first = all
            .filter((r) => r.customerId === id)
            .map((r) => r.date)
            .sort()[0];
        const amount = sum(own);
        return {
          ...customer(id),
          segment: first < from ? ('repeat' as const) : ('first' as const),
          firstOrderDate: first,
          lastOrderDate: own
            .map((r) => r.date)
            .sort()
            .at(-1)!,
          orderCount: own.length,
          salesAmount: money(amount),
          averageOrderAmount: average(amount, own.length),
        };
      })
      .sort(
        (a, b) =>
          Number(cents(b.salesAmount) - cents(a.salesAmount)) ||
          a.name.localeCompare(b.name, 'ru'),
      );
  const summary = (
    rows: Row[],
    from: string,
  ): CompanyComposition['summary'] => {
    const b = buyers(rows, from),
      m = rows.filter((r) => cents(r.mix.mattress) > 0n);
    return {
      orderCount: rows.length,
      salesAmount: money(sum(rows)),
      linkedOrderCount: rows.filter((r) => r.customerId).length,
      withoutCustomerOrderCount: rows.filter((r) => !r.customerId).length,
      buyerCount: b.length,
      firstBuyerCount: b.filter((r) => r.segment === 'first').length,
      repeatBuyerCount: b.filter((r) => r.segment === 'repeat').length,
      individualBuyerCount: b.filter((r) => r.type === 'individual').length,
      legalEntityBuyerCount: b.filter((r) => r.type === 'legalEntity').length,
      mattressOrderCount: m.length,
      mattressContractCount: m.length,
      mattressKnownQuantity: m.reduce((n, r) => n + (r.quantity ?? 0), 0),
      mattressMissingDetailsCount: m.filter((r) => r.quantity === null).length,
      serviceOrderCount: rows.filter((r) => cents(r.mix.services) > 0n).length,
    };
  };
  if (view === 'buyers') {
    const filtered = buyers(current, foundation.scope.period.dateFrom).filter(
      (r) =>
        (!params.get('segment') || r.segment === params.get('segment')) &&
        (!params.get('type') || r.type === params.get('type')) &&
        (!params.get('search') ||
          r.name
            .toLocaleLowerCase('ru-RU')
            .includes(params.get('search')!.toLocaleLowerCase('ru-RU'))),
    );
    const page = Number(params.get('page') ?? 1),
      pageSize = Number(params.get('pageSize') ?? 25);
    return {
      scope: foundation.scope,
      total: filtered.length,
      totalAmount: money(
        filtered.reduce((n, r) => n + cents(r.salesAmount), 0n),
      ),
      page,
      pageSize,
      data: filtered.slice((page - 1) * pageSize, page * pageSize),
    };
  }
  if (view === 'details') {
    let rows = current;
    const kind = params.get('kind') as Kind | null,
      service = params.get('serviceKind') as Service | null;
    if (params.get('customerId'))
      rows = rows.filter((r) => r.customerId === params.get('customerId'));
    if (params.get('view') === 'withoutCustomer')
      rows = rows.filter((r) => !r.customerId);
    if (params.get('productType'))
      rows = rows.filter(
        (r) =>
          (r.productType ?? 'cabinetFurniture') === params.get('productType'),
      );
    if (kind === 'mattress')
      rows = rows.filter((r) => cents(r.mix.mattress) > 0n);
    if (service) rows = rows.filter((r) => cents(r.lines[service]) > 0n);
    if (params.get('mattressSeries'))
      rows = rows.filter((r) => r.series === params.get('mattressSeries'));
    if (params.get('mattressDetails'))
      rows = rows.filter((r) => r.series === null);
    const amount = (r: Row) =>
      service ? r.lines[service] : kind ? r.mix[kind] : r.amount;
    rows = [...rows].sort(
      (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
    );
    const page = Number(params.get('page') ?? 1),
      pageSize = Number(params.get('pageSize') ?? 25);
    return {
      scope: foundation.scope,
      view: (params.get('view') ?? 'orders') as CompanyDetails['view'],
      basis: 'orderDate',
      asOfDate: '2026-11-05',
      page,
      pageSize,
      total: rows.length,
      totalAmount: money(sum(rows, amount)),
      data: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => ({
        id: r.id,
        orderId: r.id,
        number: `ОБЗОР-${r.id.split('-').at(-1)}/У`,
        date: r.date,
        showroomName:
          r.showroomId === firstShowroom
            ? 'Салон на Ленинском'
            : r.showroomId
              ? 'Архивный салон'
              : null,
        creatorName:
          r.creatorId === '1'
            ? 'Администратор Алексей'
            : 'Иванова Анна Сергеевна',
        amount: amount(r),
      })),
    };
  }
  const mix = (['furniture', 'mattress', 'services'] as const).map((kind) => {
    const rows =
      kind === 'mattress'
        ? current.filter((r) => cents(r.mix.mattress) > 0n)
        : current;
    return {
      kind,
      amount: money(sum(rows, (r) => r.mix[kind])),
      orderCount: rows.length,
      contractCount: rows.length,
    };
  });
  const services = (['delivery', 'assembly', 'other'] as const).map((kind) => ({
    kind,
    amount: money(sum(current, (r) => r.lines[kind])),
    orderCount: current.filter((r) => cents(r.lines[kind]) > 0n).length,
  }));
  const mattressRows = current.filter((r) => cents(r.mix.mattress) > 0n);
  const series = [...new Set(mattressRows.map((r) => r.series))].map(
    (series) => {
      const rows = mattressRows.filter((r) => r.series === series),
        known = rows.reduce((n, r) => n + (r.quantity ?? 0), 0),
        missing = rows.filter((r) => r.quantity === null).length,
        amount = sum(rows, (r) => r.mix.mattress);
      return {
        series,
        amount: money(amount),
        contractCount: rows.length,
        orderCount: rows.length,
        knownQuantity: known,
        quantity: missing ? null : known,
        missingDetailsCount: missing,
        averageUnitAmount: missing ? null : average(amount, known),
      };
    },
  );
  const contract = sum(current, (r) => r.mix.services),
    lines = services.reduce((n, r) => n + cents(r.amount), 0n);
  return {
    ...foundation,
    summary: summary(current, foundation.scope.period.dateFrom),
    comparisonSummary: foundation.scope.comparisonPeriod
      ? summary(
          period(foundation.scope.comparisonPeriod),
          foundation.scope.comparisonPeriod.dateFrom,
        )
      : null,
    mix,
    services,
    mattressSeries: series,
    serviceCoverage: {
      contractAmount: money(contract),
      lineAmount: money(lines),
      differenceAmount: money(contract - lines),
      mismatchContractCount: current.filter(
        (r) =>
          Object.entries(r.lines)
            .filter(([kind]) => kind !== 'lifting')
            .reduce((n, [, v]) => n + cents(v), 0n) !== cents(r.mix.services),
      ).length,
    },
  };
}
