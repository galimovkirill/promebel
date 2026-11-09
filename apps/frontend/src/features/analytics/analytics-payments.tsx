import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Grid,
  Skeleton,
  Space,
  Table,
  Typography,
} from 'antd';
import { useCallback, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps, TooltipValueType } from 'recharts';
import type { CompanyPayments } from '../../api/types';
import { formatOrderDate } from '../orders/order-date';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import { analyticsSearchParams } from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';
import type { AnalyticsDetailSelection } from './analytics-details';
import {
  AnalyticsContractHistory,
  PaymentRecords,
  PAYMENT_TITLES,
} from './analytics-payment-records';
import type { PaymentSelection, PaymentRow } from './analytics-payment-records';
import {
  analyticsChartPoints,
  analyticsCount,
  analyticsKopecks,
  analyticsMoney,
  analyticsRange,
} from './analytics-values';
import type { AnalyticsChartPoint } from './analytics-values';

type OpenSelection = (selection: PaymentSelection) => void;
const compact = (v: number) =>
  new Intl.NumberFormat('ru-RU', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(v);

function CashTooltip({ point }: { point: AnalyticsChartPoint }) {
  return (
    <div className="statistics-chart-tooltip" role="tooltip">
      <strong>{analyticsRange(point.dateFrom, point.dateTo)}</strong>
      <span>Поступления: {analyticsMoney(point.salesAmount)}</span>
      <span>Операций всего: {analyticsCount(point.orderCount)}</span>
      {point.comparisonFrom &&
        point.comparisonTo &&
        point.comparisonSalesAmount !== null && (
          <>
            <span>
              Сравнение:{' '}
              {analyticsRange(point.comparisonFrom, point.comparisonTo)}
            </span>
            <span>{analyticsMoney(point.comparisonSalesAmount)}</span>
          </>
        )}
    </div>
  );
}
function PaymentDrawer({
  selection,
  filters,
  onClose,
}: {
  selection: PaymentSelection;
  filters: AnalyticsFilters;
  onClose: () => void;
}) {
  const [history, setHistory] = useState<PaymentRow | null>(null);
  const mobile = Grid.useBreakpoint().md === false;
  return (
    <>
      <Drawer
        className="analytics-payment-drawer"
        title={PAYMENT_TITLES[selection.view]}
        open
        onClose={onClose}
        width={mobile ? '100%' : 1160}
        closable={{ 'aria-label': 'Закрыть список платежей' }}
      >
        <PaymentRecords
          key={JSON.stringify(selection)}
          filters={filters}
          selection={selection}
          onHistory={setHistory}
        />
      </Drawer>
      {history && (
        <AnalyticsContractHistory
          row={history}
          onClose={() => setHistory(null)}
        />
      )}
    </>
  );
}

export function AnalyticsPaymentTrend({
  filters,
}: {
  filters: AnalyticsFilters;
}) {
  const [selection, setSelection] = useState<PaymentSelection | null>(null);
  const query = analyticsSearchParams(filters).toString();
  const result = useQuery<CompanyPayments>({
    queryKey: queryKeys.companyAnalyticsPayments(query),
    queryFn: () => api(`/statistics/company/payments?${query}`),
    retry: false,
  });
  if (result.isPending || result.isError) {
    return (
      <Card
        className="analytics-cash-chart"
        title={<Typography.Title level={2}>Динамика платежей</Typography.Title>}
      >
        {result.isPending ? (
          <Skeleton active />
        ) : (
          <Alert
            type="error"
            showIcon
            message="Не удалось загрузить динамику платежей"
            description={
              <Space direction="vertical">
                <span>{result.error.message}</span>
                <Button onClick={() => void result.refetch()}>Повторить</Button>
              </Space>
            }
          />
        )}
      </Card>
    );
  }
  return (
    <>
      <CashChart data={result.data} open={setSelection} />
      {selection && (
        <PaymentDrawer
          selection={selection}
          filters={filters}
          onClose={() => setSelection(null)}
        />
      )}
    </>
  );
}

function CashChart({
  data,
  open,
}: {
  data: CompanyPayments;
  open: OpenSelection;
}) {
  const [table, setTable] = useState(false);
  const [focused, setFocused] = useState<AnalyticsChartPoint | null>(null);
  const points = useMemo(
    () =>
      analyticsChartPoints(
        {
          scope: data.scope,
          daily: data.daily.map((r) => ({
            date: r.date,
            orderCount: r.paymentCount,
            salesAmount: r.receiptsAmount,
          })),
          comparisonDaily: data.comparisonDaily.map((r) => ({
            date: r.date,
            orderCount: r.paymentCount,
            salesAmount: r.receiptsAmount,
          })),
        },
        'amount',
      ),
    [data],
  );
  const openPoint = useCallback(
    (p: AnalyticsChartPoint) =>
      open({
        view: 'ledger',
        dateFrom: p.dateFrom,
        dateTo: p.dateTo,
      }),
    [open],
  );
  const shape = useCallback(
    (props: unknown) => {
      const { x, y, width, height, index } = props as {
        x: number;
        y: number;
        width: number;
        height: number;
        index: number;
      };
      const point = points[index];
      if (!point) return <g />;
      return (
        <rect
          x={x}
          y={height < 0 ? y + height : y}
          width={width}
          height={Math.abs(height)}
          rx={3}
          fill="#326b5b"
          role="button"
          tabIndex={0}
          aria-label={`Платежи за ${analyticsRange(point.dateFrom, point.dateTo)}: ${analyticsMoney(point.salesAmount)}`}
          aria-describedby="analytics-cash-tooltip"
          onClick={() => openPoint(point)}
          onFocus={() => setFocused(point)}
          onBlur={() => setFocused(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPoint(point);
            }
          }}
        />
      );
    },
    [points, openPoint],
  );
  const hover = ({
    active,
    payload,
  }: TooltipContentProps<TooltipValueType, string | number>) =>
    active && payload?.[0] ? (
      <CashTooltip point={payload[0].payload as AnalyticsChartPoint} />
    ) : null;
  return (
    <Card
      className="analytics-cash-chart"
      title={<Typography.Title level={2}>Динамика платежей</Typography.Title>}
    >
      <div className="analytics-cash-chart-heading">
        <Typography.Text type="secondary">
          По дате платежа, включая заказы прошлых периодов.
        </Typography.Text>
      </div>
      {!data.summary.paymentCount && !data.comparisonSummary?.paymentCount ? (
        <Empty description="Нет платежей за выбранный период" />
      ) : (
        <div
          className="analytics-trend-chart"
          role="group"
          aria-label="График платежей"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={points}
              margin={{ top: 16, left: 0, right: 12, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#e8ede6" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#76837b' }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                width={66}
                tick={{ fontSize: 11, fill: '#76837b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={compact}
              />
              <Tooltip
                active={focused ? false : undefined}
                content={hover}
                cursor={{ fill: '#eef3ed' }}
              />
              <Bar
                dataKey="amount"
                maxBarSize={34}
                minPointSize={3}
                isAnimationActive={false}
                shape={shape}
              />
              {data.comparisonSummary && (
                <Line
                  dataKey="comparedAmount"
                  stroke="#92a783"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
          {focused && (
            <div className="analytics-bar-focus" id="analytics-cash-tooltip">
              <CashTooltip point={focused} />
            </div>
          )}
        </div>
      )}
      <div className="analytics-chart-footer">
        <div className="analytics-chart-legend">
          <span>
            <i className="analytics-current-mark" />
            Выбранный период
          </span>
          {data.comparisonSummary && (
            <span>
              <i className="analytics-previous-mark" />
              Период сравнения
            </span>
          )}
        </div>
        <Button type="link" onClick={() => setTable(!table)}>
          {table ? 'Скрыть таблицу' : 'Показать таблицу платежей'}
        </Button>
      </div>
      {table && (
        <Table
          size="small"
          rowKey="dateFrom"
          dataSource={points}
          pagination={false}
          scroll={{ x: 500 }}
          columns={[
            {
              title: 'Период',
              key: 'period',
              render: (_: unknown, p: AnalyticsChartPoint) => (
                <Button type="link" onClick={() => openPoint(p)}>
                  {analyticsRange(p.dateFrom, p.dateTo)}
                </Button>
              ),
            },
            {
              title: 'Поступления',
              dataIndex: 'salesAmount',
              render: analyticsMoney,
            },
            { title: 'Операций всего', dataIndex: 'orderCount' },
            ...(data.comparisonSummary
              ? [
                  {
                    title: 'Сравнение',
                    dataIndex: 'comparisonSalesAmount',
                    render: (v: string | null) =>
                      v === null ? '—' : analyticsMoney(v),
                  },
                ]
              : []),
          ]}
        />
      )}
    </Card>
  );
}

function Upcoming({
  data,
  open,
}: {
  data: CompanyPayments;
  open: OpenSelection;
}) {
  const [table, setTable] = useState(false);
  const points = useMemo(
    () =>
      data.upcomingDaily.map((p) => ({
        ...p,
        value: Number(p.amount),
        label: formatOrderDate(p.date).slice(0, 5),
      })),
    [data.upcomingDaily],
  );
  const shape = useCallback(
    (props: unknown) => {
      const { x, y, width, height, index } = props as {
        x: number;
        y: number;
        width: number;
        height: number;
        index: number;
      };
      const p = points[index];
      if (!p || analyticsKopecks(p.amount) === 0n) return <g />;
      const action = () => open({ view: 'upcoming', dueDate: p.date });
      return (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={3}
          fill="#91a77f"
          role="button"
          tabIndex={0}
          aria-label={`По графику ${formatOrderDate(p.date)}: ${analyticsMoney(p.amount)}`}
          onClick={action}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              action();
            }
          }}
        />
      );
    },
    [points, open],
  );
  const content = ({
    active,
    payload,
  }: TooltipContentProps<TooltipValueType, string | number>) => {
    const p = payload?.[0]?.payload as (typeof points)[number] | undefined;
    return active && p ? (
      <div className="statistics-chart-tooltip">
        <strong>{formatOrderDate(p.date)}</strong>
        <span>{analyticsMoney(p.amount)}</span>
        <span>Заказов: {analyticsCount(p.orderCount)}</span>
      </div>
    ) : null;
  };
  return (
    <Card
      className="analytics-payment-upcoming"
      title={
        <Typography.Title level={2}>По графику на 30 дней</Typography.Title>
      }
      extra={
        <Typography.Text strong>
          {analyticsMoney(data.exposure.upcomingAmount)}
        </Typography.Text>
      }
    >
      <Typography.Paragraph type="secondary">
        {analyticsRange(
          data.upcomingDaily[0].date,
          data.upcomingDaily.at(-1)!.date,
        )}{' '}
        · оставшиеся платежи, включая сегодня.
      </Typography.Paragraph>
      {analyticsKopecks(data.exposure.upcomingAmount) === 0n ? (
        <Empty description="Нет оставшихся платежей по графику на 30 дней" />
      ) : (
        <div
          className="analytics-upcoming-chart"
          role="group"
          aria-label="График оставшихся платежей на 30 дней"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={points}
              margin={{ left: 0, right: 12, top: 14, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#e8ede6" />
              <XAxis
                dataKey="label"
                minTickGap={28}
                tick={{ fontSize: 11, fill: '#76837b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={66}
                tickFormatter={compact}
                tick={{ fontSize: 11, fill: '#76837b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={content} />
              <Bar
                dataKey="value"
                shape={shape}
                isAnimationActive={false}
                minPointSize={3}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="analytics-chart-footer">
        <Typography.Text type="secondary">
          По сохранённым графикам рассрочек
        </Typography.Text>
        <Button type="link" onClick={() => setTable(!table)}>
          {table ? 'Скрыть даты' : 'Показать даты и суммы'}
        </Button>
      </div>
      {table && (
        <Table
          size="small"
          rowKey="date"
          dataSource={data.upcomingDaily.filter(
            (p) => analyticsKopecks(p.amount) > 0n,
          )}
          pagination={false}
          columns={[
            {
              title: 'Срок',
              dataIndex: 'date',
              render: (date: string) => (
                <Button
                  type="link"
                  onClick={() => open({ view: 'upcoming', dueDate: date })}
                >
                  {formatOrderDate(date)}
                </Button>
              ),
            },
            { title: 'Заказов', dataIndex: 'orderCount' },
            {
              title: 'Остаток',
              dataIndex: 'amount',
              align: 'right',
              render: analyticsMoney,
            },
          ]}
        />
      )}
    </Card>
  );
}

export function AnalyticsPayments({
  data,
  filters,
  openDetails,
}: {
  data: CompanyPayments;
  filters: AnalyticsFilters;
  openDetails: (selection: AnalyticsDetailSelection) => void;
}) {
  const [selection, setSelection] = useState<PaymentSelection | null>(null);
  const [history, setHistory] = useState<PaymentRow | null>(null);
  const exposure = [
    {
      view: 'balance' as const,
      label: 'Остаток к оплате',
      amount: data.exposure.balanceAmount,
      count: data.exposure.balanceOrderCount,
    },
    {
      view: 'overdue' as const,
      label: 'Просроченные рассрочки',
      amount: data.exposure.overdueAmount,
      count: data.exposure.overdueOrderCount,
    },
    {
      view: 'dueToday' as const,
      label: 'По графику сегодня',
      amount: data.exposure.dueTodayAmount,
      count: data.exposure.dueTodayOrderCount,
    },
    {
      view: 'upcoming' as const,
      label: 'По графику на 30 дней',
      amount: data.exposure.upcomingAmount,
      count: data.exposure.upcomingOrderCount,
    },
  ];
  return (
    <div className="analytics-payments">
      <section className="analytics-action-strip" aria-label="Требует внимания">
        <Typography.Text strong>Требует внимания</Typography.Text>
        <Button onClick={() => setSelection({ view: 'overdue' })}>
          Просроченные рассрочки ·{' '}
          {analyticsCount(data.exposure.overdueOrderCount)}
        </Button>
      </section>
      <section
        className="analytics-payment-current"
        aria-label="Текущие остатки и рассрочки"
      >
        <div className="analytics-payment-section-heading">
          <Typography.Title level={2}>Остатки и рассрочки</Typography.Title>
          <Typography.Text type="secondary">
            На {formatOrderDate(data.exposure.asOfDate)} · по всем датам заказов
          </Typography.Text>
        </div>
        <div className="analytics-payment-exposure">
          {exposure.map((item) => (
            <button
              key={item.view}
              className={`analytics-payment-metric${item.view === 'overdue' ? ' overdue' : ''}`}
              onClick={() => setSelection({ view: item.view })}
            >
              <span>{item.label}</span>
              <strong>{analyticsMoney(item.amount)}</strong>
              <small>Заказов: {analyticsCount(item.count)}</small>
            </button>
          ))}
        </div>
        {data.exposure.withoutSchedule > 0 && (
          <Alert
            type="warning"
            showIcon
            message={`Без графика: ${analyticsCount(data.exposure.withoutSchedule)} из ${analyticsCount(data.exposure.installmentPlanCount)} рассрочек`}
            description="Эти рассрочки не включены в просрочку и будущие платежи по датам."
            action={
              <Button
                onClick={() =>
                  openDetails({
                    title: 'Рассрочки без графика · все даты',
                    view: 'withoutSchedule',
                  })
                }
              >
                Посмотреть заказы
              </Button>
            }
          />
        )}
        {data.exposure.overpaidContractCount > 0 && (
          <Typography.Paragraph type="secondary">
            Договоров с переплатой:{' '}
            {analyticsCount(data.exposure.overpaidContractCount)}. Переплаты не
            уменьшают остатки других договоров.
          </Typography.Paragraph>
        )}
      </section>
      <div className="analytics-payment-grid">
        <Card
          className="analytics-payment-aging"
          title={<Typography.Title level={2}>Сроки просрочки</Typography.Title>}
        >
          <Typography.Paragraph type="secondary">
            Остатки по просроченным платежам рассрочек.
          </Typography.Paragraph>
          <div className="analytics-aging-buckets">
            {data.aging.map((bucket) => {
              const total = analyticsKopecks(data.exposure.overdueAmount),
                amount = analyticsKopecks(bucket.amount);
              return (
                <button
                  key={bucket.bucket}
                  onClick={() =>
                    setSelection({ view: 'overdue', bucket: bucket.bucket })
                  }
                >
                  <div>
                    <span>
                      {bucket.bucket === '61+'
                        ? '61 день и более'
                        : `${bucket.bucket} дней`}
                    </span>
                    <strong>{analyticsMoney(bucket.amount)}</strong>
                  </div>
                  <div className="analytics-aging-track">
                    <i
                      style={{
                        width: `${total > 0n ? Number((amount * 10000n) / total) / 100 : 0}%`,
                      }}
                    />
                  </div>
                  <small>
                    Заказов: {analyticsCount(bucket.orderCount)} · платежей:{' '}
                    {analyticsCount(bucket.itemCount)}
                  </small>
                </button>
              );
            })}
          </div>
          <Typography.Paragraph
            type="secondary"
            className="analytics-aging-note"
          >
            Один заказ может входить в несколько интервалов. Сегодняшние платежи
            ещё не просрочены.
          </Typography.Paragraph>
        </Card>
        <Upcoming data={data} open={setSelection} />
      </div>
      <Card
        className="analytics-payment-ledger"
        title={<Typography.Title level={2}>Платежи за период</Typography.Title>}
      >
        <PaymentRecords
          filters={filters}
          selection={{ view: 'ledger' }}
          onHistory={setHistory}
        />
      </Card>
      {selection && (
        <PaymentDrawer
          selection={selection}
          filters={filters}
          onClose={() => setSelection(null)}
        />
      )}
      {history && (
        <AnalyticsContractHistory
          row={history}
          onClose={() => setHistory(null)}
        />
      )}
    </div>
  );
}
