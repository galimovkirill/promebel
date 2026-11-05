import { Button, Card, Empty, Modal, Segmented, Table, Typography } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps, TooltipValueType } from 'recharts';
import type { CompanyOverview } from '../../api/types';
import type { AnalyticsDetailSelection } from './analytics-details';
import {
  analyticsChange,
  analyticsChartPoints,
  analyticsCount,
  analyticsMoney,
  analyticsRange,
  share,
} from './analytics-values';
import type { AnalyticsChartPoint } from './analytics-values';
import { formatOrderDate } from '../orders/order-date';

const mixKinds = [
  { kind: 'furniture', label: 'Мебель', color: '#326b5b' },
  { kind: 'mattress', label: 'Матрасы', color: '#92ac7e' },
  { kind: 'services', label: 'Услуги', color: '#d5b77c' },
] as const;
type OpenDetails = (selection: AnalyticsDetailSelection) => void;

function PointTooltip({ point }: { point: AnalyticsChartPoint }) {
  return (
    <div className="statistics-chart-tooltip" role="tooltip">
      <strong>{analyticsRange(point.dateFrom, point.dateTo)}</strong>
      <span>Сумма заказов: {analyticsMoney(point.salesAmount)}</span>
      <span>Оформлено заказов: {analyticsCount(point.orderCount)}</span>
      {point.comparisonFrom &&
        point.comparisonTo &&
        point.comparisonSalesAmount !== null && (
          <>
            <span>
              Сравнение:{' '}
              {analyticsRange(point.comparisonFrom, point.comparisonTo)}
            </span>
            <span>
              {analyticsMoney(point.comparisonSalesAmount)} · заказов:{' '}
              {analyticsCount(point.comparisonCount ?? 0)}
            </span>
          </>
        )}
    </div>
  );
}
function TrendTooltip({
  active,
  payload,
}: TooltipContentProps<TooltipValueType, string | number>) {
  const point = payload?.[0]?.payload as AnalyticsChartPoint | undefined;
  return active && point ? <PointTooltip point={point} /> : null;
}
export function AnalyticsTrend({
  data,
  openDetails,
}: {
  data: Pick<CompanyOverview, 'daily' | 'comparisonDaily' | 'scope'> & {
    summary: { orderCount: number };
    comparisonSummary: { orderCount: number } | null;
  };
  openDetails: OpenDetails;
}) {
  const [metric, setMetric] = useState<'amount' | 'count'>('amount');
  const [table, setTable] = useState(false);
  const [focusedPoint, setFocusedPoint] = useState<AnalyticsChartPoint | null>(
    null,
  );
  const points = useMemo(
    () => analyticsChartPoints(data, metric),
    [data, metric],
  );
  const openPoint = useCallback(
    (point: AnalyticsChartPoint) =>
      openDetails({
        title: `Заказы · ${analyticsRange(point.dateFrom, point.dateTo)}`,
        view: 'orders',
        dateFrom: point.dateFrom,
        dateTo: point.dateTo,
      }),
    [openDetails],
  );
  const renderBar = useCallback(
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
        <g className="analytics-chart-bar">
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            rx={3}
            fill="#326b5b"
            role="button"
            tabIndex={0}
            aria-label={`Заказы за ${analyticsRange(point.dateFrom, point.dateTo)}: ${analyticsCount(point.orderCount)}, ${analyticsMoney(point.salesAmount)}`}
            aria-describedby="analytics-bar-tooltip"
            onFocus={() => setFocusedPoint(point)}
            onBlur={() => setFocusedPoint(null)}
            onClick={() => openPoint(point)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openPoint(point);
              }
            }}
          />
        </g>
      );
    },
    [points, openPoint],
  );
  return (
    <Card
      className="analytics-trend"
      title={
        <Typography.Title level={2}>
          Динамика оформленных заказов
        </Typography.Title>
      }
      extra={
        <Segmented
          aria-label="Показатель графика"
          value={metric}
          onChange={(value) => setMetric(value as 'amount' | 'count')}
          options={[
            { label: 'Сумма', value: 'amount' },
            { label: 'Количество', value: 'count' },
          ]}
        />
      }
    >
      <Typography.Paragraph type="secondary">
        По дате заказа. Сумма включает мебель, матрасы и услуги. Нажмите на
        столбец, чтобы открыть заказы.
      </Typography.Paragraph>
      {data.summary.orderCount === 0 &&
      (data.comparisonSummary?.orderCount ?? 0) === 0 ? (
        <Empty description="Нет заказов за выбранный период" />
      ) : (
        <div
          className="analytics-trend-chart"
          role="group"
          aria-label="График оформленных заказов"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={points}
              margin={{ left: 0, right: 12, top: 16, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#e8ede6" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#76837b' }}
                tickLine={false}
                axisLine={false}
                minTickGap={22}
              />
              <YAxis
                width={metric === 'amount' ? 66 : 42}
                tick={{ fontSize: 11, fill: '#76837b' }}
                tickLine={false}
                axisLine={false}
                allowDecimals={metric === 'amount'}
                tickFormatter={(value) =>
                  metric === 'count'
                    ? analyticsCount(Number(value))
                    : new Intl.NumberFormat('ru-RU', {
                        notation: 'compact',
                        maximumFractionDigits: 1,
                      }).format(Number(value))
                }
              />
              <ChartTooltip
                active={focusedPoint ? false : undefined}
                content={TrendTooltip}
                cursor={{ fill: '#eef3ed' }}
              />
              <Bar
                dataKey="amount"
                name="Выбранный период"
                fill="#326b5b"
                maxBarSize={34}
                minPointSize={3}
                isAnimationActive={false}
                shape={renderBar}
              />
              {data.comparisonSummary && (
                <Line
                  dataKey="comparedAmount"
                  name="Период сравнения"
                  stroke="#889c80"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
          {focusedPoint && (
            <div className="analytics-bar-focus" id="analytics-bar-tooltip">
              <PointTooltip point={focusedPoint} />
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
        <Button type="link" onClick={() => setTable((value) => !value)}>
          {table ? 'Скрыть таблицу' : 'Показать таблицу'}
        </Button>
      </div>
      {table && (
        <Table
          size="small"
          rowKey="dateFrom"
          dataSource={points}
          pagination={false}
          scroll={{ x: 520 }}
          columns={[
            {
              title: 'Период',
              dataIndex: 'dateFrom',
              render: (_: string, row) => (
                <Button type="link" onClick={() => openPoint(row)}>
                  {analyticsRange(row.dateFrom, row.dateTo)}
                </Button>
              ),
            },
            { title: 'Заказов', dataIndex: 'orderCount' },
            {
              title: 'Сумма',
              dataIndex: 'salesAmount',
              render: analyticsMoney,
            },
            ...(data.comparisonSummary
              ? [
                  {
                    title: 'Период сравнения',
                    dataIndex: 'comparisonFrom',
                    render: (_: string, row: AnalyticsChartPoint) =>
                      row.comparisonFrom && row.comparisonTo
                        ? analyticsRange(row.comparisonFrom, row.comparisonTo)
                        : '—',
                  },
                  {
                    title: 'Сумма сравнения',
                    dataIndex: 'comparisonSalesAmount',
                    render: (value: string | null) =>
                      value === null ? '—' : analyticsMoney(value),
                  },
                ]
              : []),
          ]}
        />
      )}
    </Card>
  );
}

function Summary({
  data,
  openDetails,
}: {
  data: CompanyOverview;
  openDetails: OpenDetails;
}) {
  const current = data.summary;
  const old = data.comparisonSummary;
  const cards = [
    {
      title: 'Сумма оформленных заказов',
      value: current.salesAmount,
      previous: old?.salesAmount ?? null,
      money: true,
      description: 'Мебель, матрасы и услуги · по дате заказа',
      view: 'orders' as const,
      neutral: false,
    },
    {
      title: 'Оформлено заказов',
      value: String(current.orderCount),
      previous: old ? String(old.orderCount) : null,
      money: false,
      description: 'Каждый заказ учитывается один раз',
      view: 'orders' as const,
      neutral: false,
    },
    {
      title: 'Средний чек заказа',
      value: current.averageOrderAmount,
      previous: old?.averageOrderAmount ?? null,
      money: true,
      description: 'Сумма договоров / количество заказов',
      view: 'orders' as const,
      neutral: true,
    },
    {
      title: 'Поступления за вычетом возвратов',
      value: current.netReceiptsAmount,
      previous: old?.netReceiptsAmount ?? null,
      money: true,
      description: 'По дате платежа · включая старые заказы',
      view: 'payments' as const,
      neutral: false,
    },
  ];
  return (
    <div className="analytics-kpis" aria-label="Основные показатели">
      {cards.map((card, index) => {
        const change = analyticsChange(card.value, card.previous, card.money);
        return (
          <button
            key={card.title}
            className={`analytics-kpi${index === 0 ? ' analytics-kpi-primary' : ''}`}
            onClick={() =>
              openDetails({
                title:
                  card.title === 'Средний чек заказа'
                    ? 'Заказы для расчёта среднего чека'
                    : card.title,
                view: card.view,
              })
            }
          >
            <span className="analytics-kpi-label">{card.title}</span>
            <strong className="analytics-kpi-value">
              {card.value === null
                ? '—'
                : card.money
                  ? analyticsMoney(card.value)
                  : analyticsCount(Number(card.value))}
            </strong>
            {change ? (
              <span
                className={`analytics-kpi-change ${card.neutral ? 'neutral' : change.positive ? 'positive' : 'negative'}`}
              >
                <span>{change.badge}</span>
                <small>{change.absolute}</small>
              </span>
            ) : (
              <span className="analytics-kpi-change neutral">
                {card.value === null
                  ? 'Нет заказов для расчёта'
                  : 'Без сравнения'}
              </span>
            )}
            <span className="analytics-kpi-description">
              {card.description}
            </span>
            {card.view === 'payments' && (
              <span className="analytics-kpi-cash">
                Поступления {analyticsMoney(current.receiptsAmount)}
                <br />
                Возвраты {analyticsMoney(current.refundsAmount)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Exposure({
  data,
  openDetails,
}: {
  data: CompanyOverview;
  openDetails: OpenDetails;
}) {
  const e = data.exposure;
  return (
    <Card
      className="analytics-exposure"
      title={
        <Typography.Title level={2}>Оплаты под контролем</Typography.Title>
      }
      extra={<span className="analytics-today">На сегодня</span>}
    >
      <Typography.Paragraph type="secondary">
        {formatOrderDate(e.asOfDate)} · по всем датам заказов, с учётом салонов
        и создателей.
      </Typography.Paragraph>
      <button
        className="analytics-exposure-row"
        onClick={() =>
          openDetails({
            title: 'Остаток к оплате · на сегодня',
            view: 'balance',
          })
        }
      >
        <span>
          Остаток к оплате
          <small>{analyticsCount(e.balanceOrderCount)} заказов</small>
        </span>
        <strong>{analyticsMoney(e.balanceAmount)}</strong>
      </button>
      <button
        className={`analytics-exposure-row analytics-overdue${e.overdueOrderCount ? ' has-overdue' : ''}`}
        onClick={() =>
          openDetails({
            title: 'Просрочка по рассрочкам · на сегодня',
            view: 'overdue',
          })
        }
      >
        <span>
          Просрочка по рассрочкам
          <small>{analyticsCount(e.overdueOrderCount)} заказов</small>
        </span>
        <strong>{analyticsMoney(e.overdueAmount)}</strong>
      </button>
      <button
        className="analytics-exposure-row"
        onClick={() =>
          openDetails({ title: 'По графику на 30 дней', view: 'upcoming' })
        }
      >
        <span>
          По графику на 30 дней
          <small>
            {analyticsCount(e.upcomingOrderCount)} заказов · остаток по графикам
          </small>
        </span>
        <strong>{analyticsMoney(e.upcomingAmount)}</strong>
      </button>
      {e.withoutSchedule > 0 && (
        <div className="analytics-exposure-warning">
          В расчёте по датам не учтены {e.withoutSchedule} из{' '}
          {e.installmentPlanCount} рассрочек без графика.
          <Button
            type="link"
            onClick={() =>
              openDetails({
                title: 'Рассрочки без графика · все даты заказов',
                view: 'withoutSchedule',
              })
            }
          >
            Посмотреть заказы
          </Button>
        </div>
      )}
      {e.overpaidContractCount > 0 && (
        <p className="analytics-exposure-warning">
          Договоров с переплатой: {e.overpaidContractCount}. Они не уменьшают
          остатки по другим договорам.
        </p>
      )}
    </Card>
  );
}

function Showrooms({
  data,
  openDetails,
}: {
  data: CompanyOverview;
  openDetails: OpenDetails;
}) {
  const [allOpen, setAllOpen] = useState(false);
  const rows = data.showrooms;
  const largest = Math.max(...rows.map((row) => Number(row.salesAmount)), 0);
  const select = (row: CompanyOverview['showrooms'][number]) => {
    setAllOpen(false);
    openDetails({
      title: `Заказы · ${row.name}`,
      view: 'orders',
      showroomId: row.id ?? 'unassigned',
    });
  };
  return (
    <>
      <Card
        className="analytics-showrooms"
        title={
          <Typography.Title level={2}>
            Салоны: вклад в сумму заказов
          </Typography.Title>
        }
      >
        <Typography.Paragraph type="secondary">
          До пяти крупнейших за период. Доли рассчитаны от всей суммы заказов.
        </Typography.Paragraph>
        {rows.length ? (
          <div className="analytics-showroom-bars">
            {rows.slice(0, 5).map((row) => (
              <button key={row.id ?? 'unassigned'} onClick={() => select(row)}>
                <span className="analytics-showroom-name">
                  {row.name}
                  {row.id && !row.isActive && <small>Архив</small>}
                </span>
                <span className="analytics-showroom-track">
                  <i
                    style={{
                      width: `${largest ? (Number(row.salesAmount) / largest) * 100 : 0}%`,
                    }}
                  />
                </span>
                <span className="analytics-showroom-amount">
                  {analyticsMoney(row.salesAmount)}
                  <small>
                    {share(row.salesAmount, data.summary.salesAmount)} ·{' '}
                    {analyticsCount(row.orderCount)} заказов
                  </small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty description="Нет заказов для сравнения салонов" />
        )}
        <div className="analytics-card-footer">
          <Typography.Text type="secondary">
            Без салона и архивные салоны сохраняются в итогах.
          </Typography.Text>
          <Button type="link" onClick={() => setAllOpen(true)}>
            Все салоны
          </Button>
        </div>
      </Card>
      <Modal
        title="Все салоны за выбранный период"
        open={allOpen}
        onCancel={() => setAllOpen(false)}
        footer={null}
        width={800}
        closable={{ 'aria-label': 'Закрыть список салонов' }}
      >
        <Table
          rowKey={(row) => row.id ?? 'unassigned'}
          size="small"
          pagination={false}
          dataSource={rows}
          scroll={{ x: 500 }}
          columns={[
            {
              title: 'Салон',
              dataIndex: 'name',
              render: (_: string, row) => (
                <Button type="link" onClick={() => select(row)}>
                  {row.name}
                  {row.id && !row.isActive ? ' · Архив' : ''}
                </Button>
              ),
            },
            { title: 'Заказов', dataIndex: 'orderCount' },
            {
              title: 'Сумма',
              dataIndex: 'salesAmount',
              render: analyticsMoney,
            },
            {
              title: 'Доля',
              dataIndex: 'salesAmount',
              key: 'share',
              render: (value: string) => share(value, data.summary.salesAmount),
            },
          ]}
        />
      </Modal>
    </>
  );
}

function Mix({
  data,
  openDetails,
}: {
  data: CompanyOverview;
  openDetails: OpenDetails;
}) {
  const totalParts = new Intl.NumberFormat('ru-RU', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).formatToParts(Number(data.summary.salesAmount));
  const totalValue = totalParts
    .filter((part) =>
      ['integer', 'group', 'decimal', 'fraction'].includes(part.type),
    )
    .map((part) => part.value)
    .join('');
  const totalUnit =
    totalParts.find((part) => part.type === 'compact')?.value ?? '';
  const entries = mixKinds.map((kind) => ({
    ...kind,
    amount: data.mix[kind.kind],
    value: Number(data.mix[kind.kind]),
  }));
  const select = (index: number) => {
    const entry = entries[index];
    if (entry)
      openDetails({
        title: `${entry.label} · суммы договоров`,
        view: 'orders',
        kind: entry.kind,
      });
  };
  return (
    <Card
      className="analytics-mix"
      title={
        <Typography.Title level={2}>Состав суммы заказов</Typography.Title>
      }
    >
      <Typography.Paragraph type="secondary">
        Мебель, матрасы и услуги — три вида договоров.
      </Typography.Paragraph>
      {Number(data.summary.salesAmount) > 0 ? (
        <div className="analytics-mix-content">
          <div
            className="analytics-donut"
            role="img"
            aria-label="Кольцевая диаграмма суммы заказов по видам договоров"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={entries}
                  dataKey="value"
                  nameKey="label"
                  innerRadius="64%"
                  outerRadius="90%"
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                  onClick={(_, index) => select(index)}
                >
                  {entries.map((entry) => (
                    <Cell key={entry.kind} fill={entry.color} />
                  ))}
                </Pie>
                <ChartTooltip
                  formatter={(_, name) => {
                    const entry = entries.find((item) => item.label === name);
                    return entry ? analyticsMoney(entry.amount) : '';
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="analytics-donut-center">
              <strong>{totalValue}</strong>
              <span>{totalUnit} ₽</span>
            </div>
          </div>
          <div className="analytics-mix-legend">
            {entries.map((entry, index) => (
              <button key={entry.kind} onClick={() => select(index)}>
                <i style={{ background: entry.color }} />
                <span>
                  {entry.label}
                  <strong>{analyticsMoney(entry.amount)}</strong>
                  <small>{share(entry.amount, data.summary.salesAmount)}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <Empty description="Нет суммы для разбивки по видам договоров" />
      )}
    </Card>
  );
}

export function AnalyticsOverview({
  data,
  openDetails,
}: {
  data: CompanyOverview;
  openDetails: OpenDetails;
}) {
  return (
    <>
      <Summary data={data} openDetails={openDetails} />
      <div className="analytics-overview-grid">
        <AnalyticsTrend data={data} openDetails={openDetails} />
        <Exposure data={data} openDetails={openDetails} />
        <Showrooms data={data} openDetails={openDetails} />
        <Mix data={data} openDetails={openDetails} />
      </div>
      <div className="analytics-action-strip">
        <Typography.Text strong>Требует внимания</Typography.Text>
        <Button
          onClick={() =>
            openDetails({
              title: 'Просрочка по рассрочкам · на сегодня',
              view: 'overdue',
            })
          }
        >
          Просроченные рассрочки · {data.exposure.overdueOrderCount}
        </Button>
      </div>
    </>
  );
}
