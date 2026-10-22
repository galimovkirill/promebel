import { useGetIdentity } from '@refinedev/core';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Form,
  Select,
  Skeleton,
  Statistic,
  Table,
  Typography,
} from 'antd';
import type { Dayjs } from 'dayjs';
import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type {
  Statistics,
  StatisticsBreakdown,
  StatisticsOrderBalance,
  User,
} from '../../api/types';
import { formatOrderDate, currentOrderDate } from '../orders/order-date';
import { rubleFormatter } from '../orders/money';
import { StatisticsTrendChart } from './statistics-trend-chart';

type FilterForm = {
  period?: [Dayjs | null, Dayjs | null] | null;
  showroomId?: string;
  createdById?: string;
  customerType?: string;
  paymentScheme?: string;
};

const money = (value: string) => rubleFormatter.format(Number(value));
const number = new Intl.NumberFormat('ru-RU');

function orderLink(
  field: string,
  value: string,
  dateFrom?: string | null,
  dateTo?: string | null,
) {
  const params = new URLSearchParams();
  const filters = [
    { field, operator: field === 'number' ? 'contains' : 'eq', value },
    ...(dateFrom && dateTo
      ? [
          { field: 'orderDateFrom', operator: 'gte', value: dateFrom },
          { field: 'orderDateTo', operator: 'lte', value: dateTo },
        ]
      : []),
  ];
  filters.forEach((filter, index) => {
    params.set(`filters[${index}][field]`, filter.field);
    params.set(`filters[${index}][operator]`, filter.operator);
    params.set(`filters[${index}][value]`, filter.value);
  });
  return `/orders?${params.toString()}`;
}

function Change({ value }: { value: string | null }) {
  if (value == null)
    return (
      <span className="statistics-change statistics-change-neutral">
        Нет данных для сравнения
      </span>
    );
  const numeric = Number(value);
  return (
    <span
      className={`statistics-change ${numeric >= 0 ? 'statistics-change-up' : 'statistics-change-down'}`}
    >
      {numeric >= 0 ? '+' : ''}
      {number.format(numeric)}% к прошлому периоду
    </span>
  );
}

function BreakdownTable({
  title,
  firstColumn,
  rows,
  field,
  period,
}: {
  title: string;
  firstColumn: string;
  rows: StatisticsBreakdown[];
  field: 'showroomId' | 'createdById';
  period: Statistics['period'];
}) {
  return (
    <section
      className="statistics-panel statistics-breakdown"
      aria-label={title}
    >
      <Typography.Title level={2}>{title}</Typography.Title>
      <Table<StatisticsBreakdown>
        rowKey="key"
        dataSource={rows}
        pagination={false}
        size="small"
        scroll={{ x: 850 }}
        locale={{ emptyText: 'Нет данных за выбранный период' }}
      >
        <Table.Column<StatisticsBreakdown>
          title={firstColumn}
          dataIndex="label"
          render={(value: string, row) =>
            row.key === 'none' ? (
              value
            ) : (
              <Link
                to={orderLink(field, row.key, period.dateFrom, period.dateTo)}
              >
                {value}
              </Link>
            )
          }
        />
        <Table.Column<StatisticsBreakdown>
          title="Заказов"
          dataIndex="orderCount"
          align="right"
        />
        <Table.Column<StatisticsBreakdown>
          title="Сумма"
          dataIndex="totalAmount"
          align="right"
          render={money}
        />
        <Table.Column<StatisticsBreakdown>
          title="Оплачено"
          dataIndex="paidAmount"
          align="right"
          render={money}
        />
        <Table.Column<StatisticsBreakdown>
          title="Остаток"
          dataIndex="balance"
          align="right"
          render={money}
        />
        <Table.Column<StatisticsBreakdown>
          title="Средний чек"
          dataIndex="averageAmount"
          align="right"
          render={money}
        />
        <Table.Column<StatisticsBreakdown>
          title="Доля"
          dataIndex="share"
          align="right"
          render={(value: string) => `${number.format(Number(value))}%`}
        />
      </Table>
    </section>
  );
}

export function StatisticsPage() {
  const { data: user } = useGetIdentity<User>();
  const [searchParams, setSearchParams] = useSearchParams();
  const designerId = user?.role === 'designer' ? user.id : undefined;
  const today = currentOrderDate();
  const dateFrom = searchParams.get('dateFrom');
  const dateTo = searchParams.get('dateTo');
  useEffect(() => {
    if (!designerId || searchParams.get('createdById') === designerId) return;
    const next = new URLSearchParams(searchParams);
    next.set('createdById', designerId);
    setSearchParams(next, { replace: true });
  }, [designerId, searchParams, setSearchParams]);
  const requestParams = useMemo(() => {
    const next = new URLSearchParams();
    if (dateFrom && dateTo) {
      next.set('dateFrom', dateFrom);
      next.set('dateTo', dateTo);
    }
    for (const key of ['showroomId', 'customerType', 'paymentScheme']) {
      const value = searchParams.get(key);
      if (value) next.set(key, value);
    }
    const createdById = designerId ?? searchParams.get('createdById');
    if (createdById) next.set('createdById', createdById);
    return next;
  }, [dateFrom, dateTo, designerId, searchParams]);
  const report = useQuery({
    queryKey: queryKeys.statistics(requestParams.toString()),
    queryFn: () => api<Statistics>(`/statistics?${requestParams.toString()}`),
    retry: false,
    enabled: Boolean(user),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
  const initialValues: FilterForm = {
    period:
      dateFrom && dateTo
        ? [
            currentOrderDate(new Date(`${dateFrom}T12:00:00Z`)),
            currentOrderDate(new Date(`${dateTo}T12:00:00Z`)),
          ]
        : undefined,
    showroomId: searchParams.get('showroomId') ?? undefined,
    createdById: designerId ?? searchParams.get('createdById') ?? undefined,
    customerType: searchParams.get('customerType') ?? undefined,
    paymentScheme: searchParams.get('paymentScheme') ?? undefined,
  };
  const setPeriod = (from: Dayjs, to: Dayjs) => {
    const next = new URLSearchParams(searchParams);
    next.set('dateFrom', from.format('YYYY-MM-DD'));
    next.set('dateTo', to.format('YYYY-MM-DD'));
    setSearchParams(next);
  };
  const data = report.data;
  return (
    <section className="statistics-page" aria-labelledby="statistics-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">АНАЛИТИКА ПРОДАЖ И ОПЛАТ</span>
          <Typography.Title id="statistics-title" level={1}>
            Статистика
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Заказы, оплаты и текущие остатки.
          </Typography.Paragraph>
        </div>
      </div>
      <Form<FilterForm>
        key={searchParams.toString()}
        className="statistics-filters"
        layout="vertical"
        initialValues={initialValues}
        onFinish={(values) => {
          const next = new URLSearchParams();
          const [from, to] = values.period ?? [];
          if (from && to) {
            next.set('dateFrom', from.format('YYYY-MM-DD'));
            next.set('dateTo', to.format('YYYY-MM-DD'));
          }
          for (const key of [
            'showroomId',
            'customerType',
            'paymentScheme',
          ] as const) {
            if (values[key]) next.set(key, values[key]!);
          }
          const createdById = designerId ?? values.createdById;
          if (createdById) next.set('createdById', createdById);
          setSearchParams(next);
        }}
      >
        <div
          className="statistics-quick-periods"
          aria-label="Быстрый выбор периода"
        >
          <Button onClick={() => setPeriod(today, today)}>Сегодня</Button>
          <Button onClick={() => setPeriod(today.subtract(6, 'day'), today)}>
            7 дней
          </Button>
          <Button onClick={() => setPeriod(today.startOf('month'), today)}>
            Текущий месяц
          </Button>
          <Button
            onClick={() =>
              setPeriod(
                today.month(Math.floor(today.month() / 3) * 3).startOf('month'),
                today,
              )
            }
          >
            Квартал
          </Button>
          <Button onClick={() => setPeriod(today.startOf('year'), today)}>
            Год
          </Button>
        </div>
        <div className="statistics-filter-grid">
          <Form.Item name="period" label="Период">
            <DatePicker.RangePicker
              format="DD.MM.YYYY"
              placeholder={['С', 'По']}
              aria-label="Период статистики"
            />
          </Form.Item>
          <Form.Item name="showroomId" label="Салон">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Все салоны"
              options={(data?.filters.showrooms ?? []).map((item) => ({
                value: item.id,
                label: item.label,
              }))}
            />
          </Form.Item>
          <Form.Item name="createdById" label="Создатель заказа">
            <Select
              allowClear={!designerId}
              disabled={Boolean(designerId)}
              showSearch
              optionFilterProp="label"
              placeholder="Все сотрудники"
              options={(designerId && user
                ? [{ id: user.id, label: user.name }]
                : (data?.filters.creators ?? [])
              ).map((item) => ({ value: item.id, label: item.label }))}
            />
          </Form.Item>
          <Form.Item name="customerType" label="Тип клиента">
            <Select
              allowClear
              placeholder="Все клиенты"
              options={[
                { value: 'individual', label: 'Физические лица' },
                { value: 'legalEntity', label: 'Юридические лица' },
              ]}
            />
          </Form.Item>
          <Form.Item name="paymentScheme" label="Оплата">
            <Select
              allowClear
              placeholder="Все варианты"
              options={[
                { value: 'regular', label: 'Обычная' },
                { value: 'installment', label: 'Рассрочка' },
              ]}
            />
          </Form.Item>
        </div>
        <div className="statistics-filter-actions">
          <Button
            onClick={() =>
              setSearchParams(designerId ? { createdById: designerId } : {})
            }
          >
            Сбросить
          </Button>
          <Button type="primary" htmlType="submit" loading={report.isFetching}>
            Применить
          </Button>
        </div>
      </Form>
      {report.isError && (
        <Alert
          type="error"
          showIcon
          role="alert"
          message="Не удалось загрузить статистику. Попробуйте ещё раз."
          action={
            <Button onClick={() => void report.refetch()}>Повторить</Button>
          }
        />
      )}
      {report.isLoading && (
        <div className="statistics-loading">
          <Skeleton active paragraph={{ rows: 10 }} />
        </div>
      )}
      {data && (
        <>
          <section aria-labelledby="orders-summary-title">
            <Typography.Title level={2} id="orders-summary-title">
              Заказы за период
            </Typography.Title>
            <div className="statistics-summary-grid">
              <div className="statistics-card">
                <Statistic
                  title="Заказов"
                  value={data.orders.count}
                  formatter={(value) => number.format(Number(value))}
                />
                <Change value={data.comparison.orderCountPercent} />
              </div>
              <div className="statistics-card">
                <Statistic
                  title="Сумма заказов"
                  value={money(data.orders.totalAmount)}
                />
                <Change value={data.comparison.totalAmountPercent} />
              </div>
              <div className="statistics-card">
                <Statistic
                  title="Оплачено по заказам"
                  value={money(data.orders.paidAmount)}
                />
              </div>
              <div className="statistics-card">
                <Statistic
                  title="Остаток к оплате"
                  value={money(data.orders.balance)}
                />
                <span className="statistics-card-note">
                  Не означает просрочку
                </span>
              </div>
              <div className="statistics-card">
                <Statistic
                  title="Средний чек"
                  value={money(data.orders.averageAmount)}
                />
                <Change value={data.comparison.averageAmountPercent} />
              </div>
              <div className="statistics-card">
                <Statistic
                  title="Доля рассрочек"
                  value={`${number.format(Number(data.orders.installmentShare))}%`}
                />
              </div>
            </div>
          </section>
          <StatisticsTrendChart points={data.trend} />
          <div className="statistics-two-column">
            <BreakdownTable
              title="Продажи по салонам"
              firstColumn="Салон"
              rows={data.byShowroom}
              field="showroomId"
              period={data.period}
            />
            <BreakdownTable
              title="Продажи по сотрудникам"
              firstColumn="Создатель"
              rows={data.byCreator}
              field="createdById"
              period={data.period}
            />
          </div>
          <section
            className="statistics-panel"
            aria-labelledby="cashflow-title"
          >
            <Typography.Title level={2} id="cashflow-title">
              Оплаты за период
            </Typography.Title>
            <div className="statistics-cashflow-summary">
              <Statistic
                title="Поступления"
                value={money(data.cashFlow.receipts)}
              />
              <Statistic
                title="Возвраты"
                value={money(data.cashFlow.refunds)}
              />
              <div>
                <Statistic
                  title="Чистые поступления"
                  value={money(data.cashFlow.netReceipts)}
                />
                <Change value={data.comparison.netReceiptsPercent} />
              </div>
            </div>
            <div className="statistics-payment-groups">
              {[
                [
                  'Чистые поступления по способу оплаты',
                  data.cashFlow.byMethod,
                ],
                ['Чистые поступления по назначению', data.cashFlow.byPurpose],
                [
                  'Чистые поступления по сотруднику, принявшему оплату',
                  data.cashFlow.byRecipient,
                ],
              ].map(([title, rows]) => (
                <div key={String(title)}>
                  <Typography.Text strong>{String(title)}</Typography.Text>
                  {(rows as Statistics['cashFlow']['byMethod']).length ? (
                    (rows as Statistics['cashFlow']['byMethod']).map((row) => (
                      <div className="statistics-payment-row" key={row.key}>
                        <span>{row.label}</span>
                        <strong>{money(row.amount)}</strong>
                      </div>
                    ))
                  ) : (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="Нет оплат"
                    />
                  )}
                </div>
              ))}
            </div>
          </section>
          <section
            className="statistics-panel"
            aria-labelledby="balances-title"
          >
            <Typography.Title level={2} id="balances-title">
              Наибольший остаток
            </Typography.Title>
            <Table<StatisticsOrderBalance>
              rowKey="id"
              dataSource={data.largestBalances}
              pagination={false}
              scroll={{ x: 900 }}
              locale={{ emptyText: 'Нет заказов с остатком' }}
            >
              <Table.Column<StatisticsOrderBalance>
                title="Заказ"
                dataIndex="number"
                render={(value: string) => (
                  <Link to={orderLink('number', value)}>{value}</Link>
                )}
              />
              <Table.Column<StatisticsOrderBalance>
                title="Клиент"
                dataIndex="customer"
              />
              <Table.Column<StatisticsOrderBalance>
                title="Салон"
                dataIndex="showroom"
              />
              <Table.Column<StatisticsOrderBalance>
                title="Дата"
                dataIndex="orderDate"
                render={formatOrderDate}
              />
              <Table.Column<StatisticsOrderBalance>
                title="Сумма"
                dataIndex="totalAmount"
                align="right"
                render={money}
              />
              <Table.Column<StatisticsOrderBalance>
                title="Оплачено"
                dataIndex="paidAmount"
                align="right"
                render={money}
              />
              <Table.Column<StatisticsOrderBalance>
                title="Остаток"
                dataIndex="balance"
                align="right"
                render={money}
              />
            </Table>
          </section>
        </>
      )}
    </section>
  );
}
