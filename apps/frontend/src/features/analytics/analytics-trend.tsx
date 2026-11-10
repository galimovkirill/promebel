import { Button, Card, Empty, Segmented, Table, Typography } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps, TooltipValueType } from 'recharts';
import type { CompanyTeam } from '../../api/types';
import type { AnalyticsDetailSelection } from './analytics-details';
import {
  analyticsChartPoints,
  analyticsCount,
  analyticsMoney,
  analyticsRange,
} from './analytics-values';
import type { AnalyticsChartPoint } from './analytics-values';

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
  data: Pick<CompanyTeam, 'daily' | 'comparisonDaily' | 'scope'> & {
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
