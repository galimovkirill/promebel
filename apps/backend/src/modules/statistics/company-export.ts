import {
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import type {
  CompanyDetailsDto,
  CompanyDetailsQueryDto,
} from './company-overview.dto';
import type {
  CompanyBuyersDto,
  CompanyBuyersQueryDto,
  CompanyCompositionDto,
} from './company-composition.dto';
import type {
  CompanyPaymentDetailsDto,
  CompanyPaymentDetailsQueryDto,
} from './company-payments.dto';
import type { CompanyTeamDto } from './company-team.dto';
import type {
  CompanyCompositionExportQueryDto,
  CompanyTeamExportQueryDto,
} from './company-export.dto';

export const COMPANY_EXPORT_MAX_ROWS = 10000;
type Cell = {
  kind: 'text' | 'money' | 'integer';
  value: string | number | null | undefined;
};
const text = (value: Cell['value']): Cell => ({ kind: 'text', value });
const money = (value: string | null | undefined): Cell => ({
  kind: 'money',
  value,
});
const integer = (value: number): Cell => ({ kind: 'integer', value });
const Decimal = Prisma.Decimal.clone({ precision: 40 });
export function csvCell(cell: Cell) {
  let value = cell.value == null ? '' : String(cell.value);
  if (cell.kind === 'money' && value) {
    if (!/^-?\d+\.\d{2}$/.test(value))
      throw new InternalServerErrorException('Некорректная сумма в экспорте.');
    value = value.replace('.', ',');
  }
  if (cell.kind === 'integer' && !/^\d+$/.test(value))
    throw new InternalServerErrorException(
      'Некорректное количество в экспорте.',
    );
  // Only tightly validated numbers bypass formula escaping. Quotes alone are insufficient.
  if (
    cell.kind === 'text' &&
    // eslint-disable-next-line no-control-regex -- Control characters can precede spreadsheet formulas.
    (/^[\s\u0000-\u001f]*[=+\-@]/u.test(value) || /^[\t\r\n]/.test(value))
  )
    value = `'${value}`;
  return `"${value.replaceAll('"', '""')}"`;
}
export function assertCompleteExport(total: number, returned: number) {
  if (total > COMPANY_EXPORT_MAX_ROWS)
    throw new UnprocessableEntityException(
      'В экспорте больше 10 000 записей. Сузьте фильтры и повторите.',
    );
  if (total !== returned)
    throw new InternalServerErrorException(
      'Не удалось получить все записи для экспорта. Повторите попытку.',
    );
}
const date = (value: string) => value.split('-').reverse().join('.');
const LABELS: Record<string, string> = {
  view: 'Список',
  direction: 'Порядок сортировки',
  kind: 'Вид договора',
  productType: 'Тип изделия',
  serviceKind: 'Услуга',
  customerId: 'Покупатель (ID)',
  mattressSeries: 'Серия матрасов',
  mattressDetails: 'Подробности матрасов',
  bucket: 'Интервал просрочки',
  dueDate: 'Срок по графику',
  segment: 'Покупки',
  type: 'Тип клиента',
  search: 'Поиск',
  sort: 'Сортировка',
  table: 'Таблица',
};
const VALUES: Record<string, string> = {
  furniture: 'Мебель',
  cabinetFurniture: 'Корпусная мебель',
  bed: 'Кровати',
  mattress: 'Матрасы',
  services: 'Услуги',
  delivery: 'Доставка',
  assembly: 'Сборка',
  other: 'Прочие услуги',
  unknown: 'Не указаны',
  first: 'Первичные',
  repeat: 'Повторные',
  individual: 'Физическое лицо',
  legalEntity: 'Юридическое лицо',
  asc: 'По возрастанию',
  desc: 'По убыванию',
  name: 'Имя / название',
  count: 'Количество заказов',
  amount: 'Сумма заказов',
  average: 'Средний чек',
  showroomCount: 'Количество салонов',
  showrooms: 'Салоны',
  creators: 'Сотрудники',
  mattressSeries: 'Серии матрасов',
  contracts: 'Виды договоров',
  ledger: 'Платежи',
  orders: 'Заказы',
  payments: 'Платежи',
  balance: 'Остатки к оплате',
  overdue: 'Просроченные рассрочки',
  currentMonth: 'Остаток к оплате на текущий месяц',
  withoutShowroom: 'Без салона',
  withoutCustomer: 'Без клиента',
  withoutSchedule: 'Рассрочки без графика',
};
type CsvReport = {
  title: string;
  filename: string;
  scope: CompanyStatisticsScopeDto;
  basis: 'orderDate' | 'paymentDate' | 'current';
  asOfDate?: string;
  schedulePeriod?: { dateFrom: string; dateTo: string };
  generatedAt?: string;
  filters: object;
  total: number;
  totalAmount?: string;
  columns: string[];
  rows: Cell[][];
};
export function companyCsvReport(report: CsvReport) {
  assertCompleteExport(report.total, report.rows.length);
  const rows: Cell[][] = [
    [text('Отчёт'), text(report.title)],
    [text('Данные'), text('По текущим записям CRM')],
    [
      text('Сформировано (МСК)'),
      text(
        new Intl.DateTimeFormat('ru-RU', {
          timeZone: 'Europe/Moscow',
          dateStyle: 'short',
          timeStyle: 'medium',
        }).format(
          report.generatedAt ? new Date(report.generatedAt) : new Date(),
        ),
      ),
    ],
    [
      text('Основание'),
      text(
        report.basis === 'current'
          ? 'На текущую дату, по всем датам заказов'
          : report.basis === 'paymentDate'
            ? 'По дате платежа, включая заказы прошлых периодов'
            : 'По дате оформления заказа',
      ),
    ],
    [text('Период с'), text(date(report.scope.period.dateFrom))],
    [text('Период по'), text(date(report.scope.period.dateTo))],
    [
      text('Сравнение с'),
      text(
        report.scope.comparisonPeriod
          ? date(report.scope.comparisonPeriod.dateFrom)
          : 'Без сравнения',
      ),
    ],
    [
      text('Сравнение по'),
      text(
        report.scope.comparisonPeriod
          ? date(report.scope.comparisonPeriod.dateTo)
          : '',
      ),
    ],
    [
      text('Салоны (ID)'),
      text(
        report.scope.showroomIds.length
          ? report.scope.showroomIds
              .map((id) => (id === 'unassigned' ? 'Без салона' : id))
              .join(', ')
          : 'Все салоны',
      ),
    ],
    [
      text('Создатели (ID)'),
      text(
        report.scope.creatorIds.length
          ? report.scope.creatorIds.join(', ')
          : 'Все создатели',
      ),
    ],
  ];
  if (report.schedulePeriod)
    rows.push(
      [text('Сроки платежей с'), text(date(report.schedulePeriod.dateFrom))],
      [text('Сроки платежей по'), text(date(report.schedulePeriod.dateTo))],
    );
  if (report.asOfDate)
    rows.push([text('Дата расчёта'), text(date(report.asOfDate))]);
  for (const [key, value] of Object.entries(report.filters))
    if (LABELS[key] && value !== undefined && value !== '')
      rows.push([
        text(LABELS[key]),
        text(
          [
            'view',
            'kind',
            'productType',
            'serviceKind',
            'mattressDetails',
            'direction',
            'segment',
            'type',
            'sort',
            'table',
          ].includes(key)
            ? (VALUES[String(value)] ?? String(value))
            : String(value),
        ),
      ]);
  rows.push([text('Записей'), integer(report.total)]);
  if (report.totalAmount !== undefined)
    rows.push([text('Итого, ₽'), money(report.totalAmount)]);
  rows.push([], report.columns.map(text), ...report.rows);
  return {
    filename: `${report.filename}-${(report.schedulePeriod ?? report.scope.period).dateFrom}-${(report.schedulePeriod ?? report.scope.period).dateTo}.csv`,
    content:
      '\ufeff' +
      rows.map((r) => r.map(csvCell).join(';')).join('\r\n') +
      '\r\n',
  };
}
export function detailsCsv(
  data: CompanyDetailsDto,
  input: CompanyDetailsQueryDto,
) {
  return companyCsvReport({
    title: VALUES[data.view] ?? 'Заказы',
    filename: `company-${data.view}`,
    scope: data.scope,
    basis: data.basis,
    asOfDate: data.basis === 'current' ? data.asOfDate : undefined,
    filters: input,
    total: data.total,
    totalAmount: data.totalAmount,
    columns: [
      'ID записи',
      'ID заказа',
      'Договор / заказ',
      'Дата',
      'Салон',
      'Создатель',
      'Сумма, ₽',
    ],
    rows: data.data.map((r) => [
      text(r.id),
      text(r.orderId),
      text(r.number),
      text(date(r.date)),
      text(r.showroomName ?? 'Без салона'),
      text(r.creatorName),
      money(r.amount),
    ]),
  });
}
export function paymentDetailsCsv(
  data: CompanyPaymentDetailsDto,
  input: CompanyPaymentDetailsQueryDto,
) {
  return companyCsvReport({
    title: VALUES[data.view],
    filename: `company-payment-${data.view}`,
    scope: data.scope,
    schedulePeriod: data.currentMonthPeriod,
    basis: data.view === 'ledger' ? 'paymentDate' : 'current',
    asOfDate: data.view === 'ledger' ? undefined : data.asOfDate,
    filters: input,
    total: data.total,
    totalAmount: data.totalAmount,
    columns: [
      'ID записи',
      'ID заказа',
      'ID договора',
      'Договор',
      'Дата платежа / срок',
      'Клиент',
      'Салон',
      'Создатель',
      'Сумма / остаток, ₽',
      'По графику, ₽',
      'Оплачено по графику, ₽',
      'Дней просрочки',
      'Назначение',
    ],
    rows: data.data.map((r) => [
      text(r.id),
      text(r.orderId),
      text(r.contractId),
      text(r.number),
      text(date(r.date)),
      text(r.customerName),
      text(r.showroomName ?? 'Без салона'),
      text(r.creatorName),
      money(r.amount),
      money(r.scheduledAmount),
      money(r.paidAmount),
      r.daysOverdue === null ? text('') : integer(r.daysOverdue),
      text(r.purpose),
    ]),
  });
}
export function buyersCsv(
  data: CompanyBuyersDto,
  input: CompanyBuyersQueryDto,
) {
  return companyCsvReport({
    title: 'Покупатели за период',
    filename: 'company-buyers',
    scope: data.scope,
    basis: 'orderDate',
    filters: input,
    total: data.total,
    totalAmount: data.totalAmount,
    columns: [
      'ID покупателя',
      'Покупатель',
      'Тип',
      'Покупки',
      'Первый заказ за всю историю',
      'Последний заказ в выборке',
      'Заказов за период',
      'Сумма заказов, ₽',
      'Средний чек, ₽',
    ],
    rows: data.data.map((r) => [
      text(r.id),
      text(r.name),
      text(VALUES[r.type]),
      text(VALUES[r.segment]),
      text(date(r.firstOrderDate)),
      text(date(r.lastOrderDate)),
      integer(r.orderCount),
      money(r.salesAmount),
      money(r.averageOrderAmount),
    ]),
  });
}
export function teamCsv(
  data: CompanyTeamDto,
  input: CompanyTeamExportQueryDto,
) {
  const table = input.table ?? 'showrooms',
    sort = input.sort ?? 'amount',
    direction = input.direction ?? 'desc';
  const rows = (
    table === 'creators'
      ? data.creators.map((r) => ({
          ...r,
          category: r.role === 'admin' ? 'Администратор' : 'Дизайнер',
          showroomCount: r.showroomCount,
        }))
      : data.showrooms.map((r) => ({
          ...r,
          category:
            r.id === null ? 'Без салона' : r.isActive ? 'Действующий' : 'Архив',
          showroomCount: 0,
        }))
  ).filter(
    (r) =>
      !input.search ||
      r.name
        .toLocaleLowerCase('ru-RU')
        .includes(input.search.toLocaleLowerCase('ru-RU')),
  );
  rows.sort((a, b) => {
    const compare =
      sort === 'name'
        ? a.name.localeCompare(b.name, 'ru')
        : sort === 'count'
          ? a.metrics.orderCount - b.metrics.orderCount
          : sort === 'showroomCount'
            ? a.showroomCount - b.showroomCount
            : new Decimal(
                sort === 'average'
                  ? (a.metrics.averageOrderAmount ?? '0')
                  : a.metrics.salesAmount,
              ).comparedTo(
                sort === 'average'
                  ? (b.metrics.averageOrderAmount ?? '0')
                  : b.metrics.salesAmount,
              );
    return compare * (direction === 'asc' ? 1 : -1);
  });
  const share = (amount: string) =>
    new Decimal(data.summary.salesAmount).isZero()
      ? '0.0'
      : new Decimal(amount).div(data.summary.salesAmount).mul(100).toFixed(1);
  return companyCsvReport({
    title:
      table === 'creators'
        ? 'Сотрудники · по создателю заказа'
        : 'Показатели салонов',
    filename: `company-${table}`,
    scope: data.scope,
    basis: 'orderDate',
    filters: { ...input, table, sort, direction },
    total: rows.length,
    columns: [
      'ID',
      'Имя / название',
      'Роль на сегодня / состояние',
      'Заказов',
      'Сумма заказов, ₽',
      'Средний чек, ₽',
      'Доля суммы, %',
      'Привязанных салонов',
      'Заказов в сравнении',
      'Сумма в сравнении, ₽',
      'Средний чек в сравнении, ₽',
      'Изменение суммы, ₽',
    ],
    rows: rows.map((r) => [
      text(r.id ?? 'unassigned'),
      text(r.name),
      text(r.category),
      integer(r.metrics.orderCount),
      money(r.metrics.salesAmount),
      money(r.metrics.averageOrderAmount),
      text(share(r.metrics.salesAmount).replace('.', ',')),
      table === 'creators' ? integer(r.showroomCount) : text(''),
      r.comparison ? integer(r.comparison.orderCount) : text(''),
      money(r.comparison?.salesAmount),
      money(r.comparison?.averageOrderAmount),
      money(
        r.comparison
          ? new Decimal(r.metrics.salesAmount)
              .minus(r.comparison.salesAmount)
              .toFixed(2)
          : null,
      ),
    ]),
  });
}
export function compositionCsv(
  data: CompanyCompositionDto,
  input: CompanyCompositionExportQueryDto,
) {
  const table = input.table ?? 'mattressSeries';
  if (table === 'mattressSeries')
    return companyCsvReport({
      title: 'Матрасы по сериям',
      filename: 'company-mattress-series',
      scope: data.scope,
      basis: 'orderDate',
      filters: { ...input, table },
      total: data.mattressSeries.length,
      columns: [
        'Серия',
        'Количество, шт.',
        'Известное количество, шт.',
        'Без подробностей, договоров',
        'Договоров',
        'Заказов',
        'Сумма, ₽',
        'Средняя цена за шт., ₽',
      ],
      rows: data.mattressSeries.map((r) => [
        text(r.series ?? 'Серия не указана'),
        r.quantity === null ? text('Неизвестно') : integer(r.quantity),
        integer(r.knownQuantity),
        integer(r.missingDetailsCount),
        integer(r.contractCount),
        integer(r.orderCount),
        money(r.amount),
        money(r.averageUnitAmount),
      ]),
    });
  const rows = table === 'contracts' ? data.mix : data.services;
  const report = companyCsvReport({
    title: table === 'contracts' ? 'Состав суммы заказов' : 'Услуги в деталях',
    filename: `company-${table}`,
    scope: data.scope,
    basis: 'orderDate',
    filters: { ...input, table },
    total: rows.length,
    columns: [
      'Вид',
      'Сумма, ₽',
      'Заказов',
      'Всего заказов в выборке',
      'Договоров',
    ],
    rows: rows.map((r) => [
      text(VALUES[r.kind]),
      money(r.amount),
      integer(r.orderCount),
      integer(data.summary.orderCount),
      'contractCount' in r ? integer(r.contractCount) : text(''),
    ]),
  });
  if (table === 'services') {
    const extra = [
      ['Сумма договоров услуг', money(data.serviceCoverage.contractAmount)],
      ['Сумма строк услуг', money(data.serviceCoverage.lineAmount)],
      [
        'Разница договоры минус строки',
        money(data.serviceCoverage.differenceAmount),
      ],
      [
        'Договоров с расхождениями',
        integer(data.serviceCoverage.mismatchContractCount),
      ],
    ] as const;
    report.content = report.content.replace(
      '\r\n\r\n',
      '\r\n' +
        extra
          .map(([label, value]) => [text(label), value].map(csvCell).join(';'))
          .join('\r\n') +
        '\r\n\r\n',
    );
  }
  return report;
}
