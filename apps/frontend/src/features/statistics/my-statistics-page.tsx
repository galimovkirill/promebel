import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  Spin,
  Statistic,
  Typography,
} from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps, TooltipValueType } from 'recharts';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type { MyStatistics } from '../../api/types';
import { UI_LOCALE } from '../../config/locale';
import { formatKopecks, moneyToKopecks, rubleFormatter } from '../orders/money';

const DAY_MS = 24 * 60 * 60 * 1000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function moscowToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function defaultPeriod() {
  const today = moscowToday();
  return { dateFrom: `${today.slice(0, 7)}-01`, dateTo: today };
}

function validPeriod(dateFrom: string | null, dateTo: string | null) {
  if (
    !dateFrom ||
    !dateTo ||
    !datePattern.test(dateFrom) ||
    !datePattern.test(dateTo)
  )
    return false;
  const days =
    (Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) /
      DAY_MS +
    1;
  return days >= 1 && days <= 366;
}

function previousMonthPeriod() {
  const previous = dayjs(defaultPeriod().dateFrom).subtract(1, 'month');
  return {
    dateFrom: previous.startOf('month').format('YYYY-MM-DD'),
    dateTo: previous.endOf('month').format('YYYY-MM-DD'),
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(UI_LOCALE, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

function formatFullDate(value: string) {
  return new Intl.DateTimeFormat(UI_LOCALE, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

function money(value: string) {
  return rubleFormatter.format(Number(value));
}

function compactMoney(value: number) {
  return new Intl.NumberFormat(UI_LOCALE, {
    style: 'currency',
    currency: 'RUB',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

type ChartResolution = 'day' | 'week' | 'month';
type ChartPoint = {
  dateFrom: string;
  dateTo: string;
  orderCount: number;
  salesAmount: string;
};
type RechartsPoint = ChartPoint & {
  amount: number;
  axisLabel: string;
  detailsLabel: string;
};

const chartWording = {
  day: { title: 'дням', unit: 'день' },
  week: { title: 'неделям', unit: 'неделю' },
  month: { title: 'месяцам', unit: 'месяц' },
} as const;

function chartResolution(length: number): ChartResolution {
  if (length <= 62) return 'day';
  if (length <= 183) return 'week';
  return 'month';
}

function chartPoint(items: MyStatistics['daily']): ChartPoint {
  const salesKopecks = items.reduce(
    (total, item) => total + (moneyToKopecks(item.salesAmount) ?? 0n),
    0n,
  );
  return {
    dateFrom: items[0].date,
    dateTo: items.at(-1)!.date,
    orderCount: items.reduce((total, item) => total + item.orderCount, 0),
    salesAmount: formatKopecks(salesKopecks),
  };
}

function chartPoints(data: MyStatistics['daily'], resolution: ChartResolution) {
  if (resolution === 'day') return data.map((item) => chartPoint([item]));
  if (resolution === 'week') {
    const groups: MyStatistics['daily'][] = [];
    for (let index = 0; index < data.length; index += 7)
      groups.push(data.slice(index, index + 7));
    return groups.map(chartPoint);
  }
  const groups = new Map<string, MyStatistics['daily']>();
  for (const item of data) {
    const key = item.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()].map(chartPoint);
}

function pointLabel(point: ChartPoint, resolution: ChartResolution) {
  if (resolution === 'day') return formatFullDate(point.dateFrom);
  if (resolution === 'week')
    return `${formatFullDate(point.dateFrom)} — ${formatFullDate(point.dateTo)}`;
  return new Intl.DateTimeFormat(UI_LOCALE, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${point.dateFrom}T00:00:00Z`));
}

function pointAxisLabel(point: ChartPoint, resolution: ChartResolution) {
  if (resolution !== 'month') return formatDate(point.dateFrom);
  return new Intl.DateTimeFormat(UI_LOCALE, {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${point.dateFrom}T00:00:00Z`));
}

function SalesTooltip({
  active,
  payload,
}: TooltipContentProps<TooltipValueType, string | number>) {
  const point = payload?.[0]?.payload as RechartsPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="statistics-chart-tooltip" role="tooltip">
      <strong>{point.detailsLabel}</strong>
      <span>Сумма заказов: {money(point.salesAmount)}</span>
      <span>Оформлено заказов: {point.orderCount}</span>
    </div>
  );
}

function SalesChart({ data }: { data: MyStatistics['daily'] }) {
  const resolution = chartResolution(data.length);
  const points = chartPoints(data, resolution);
  const wording = chartWording[resolution];
  const maximum = Math.max(
    ...points.map((point) => Number(point.salesAmount)),
    0,
  );
  const chartData: RechartsPoint[] = points.map((point) => ({
    ...point,
    amount: Number(point.salesAmount),
    axisLabel: pointAxisLabel(point, resolution),
    detailsLabel: pointLabel(point, resolution),
  }));
  return (
    <Card
      className="statistics-chart-card"
      title={
        <Typography.Title level={2} className="statistics-chart-title">
          Сумма оформленных заказов по {wording.title}
        </Typography.Title>
      }
    >
      <Typography.Paragraph
        type="secondary"
        className="statistics-chart-description"
      >
        Каждый столбец показывает текущую стоимость всех договоров в заказах,
        оформленных за {wording.unit}. Наведите на столбец, чтобы увидеть
        детали.
      </Typography.Paragraph>
      <div
        className="statistics-recharts"
        role="group"
        aria-label={`График суммы оформленных заказов по ${wording.title}`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={chartData}
            accessibilityLayer
            margin={{ top: 32, right: 8, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="#e4e9e5" />
            <XAxis
              dataKey="axisLabel"
              interval="preserveStartEnd"
              tick={{ fill: '#738078', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: '#dce4df' }}
            />
            <YAxis
              domain={[0, maximum]}
              tickCount={3}
              tickFormatter={compactMoney}
              tick={{ fill: '#738078', fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={72}
            />
            <RechartsTooltip
              content={SalesTooltip}
              cursor={{ fill: 'rgb(23 79 70 / 8%)' }}
              isAnimationActive={false}
            />
            <Legend
              verticalAlign="top"
              align="left"
              height={44}
              iconType="square"
              iconSize={10}
              wrapperStyle={{ color: '#52635d', fontSize: 12 }}
            />
            <Bar
              dataKey="amount"
              name="Сумма заказов"
              fill="#2e796d"
              activeBar={{ fill: '#174f46' }}
              radius={[3, 3, 0, 0]}
              maxBarSize={56}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function MyStatisticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = useMemo(() => {
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    return validPeriod(dateFrom, dateTo)
      ? { dateFrom: dateFrom!, dateTo: dateTo! }
      : defaultPeriod();
  }, [searchParams]);
  const query = useQuery({
    queryKey: queryKeys.myStatistics(period.dateFrom, period.dateTo),
    queryFn: () =>
      api<MyStatistics>(
        `/statistics/me?${new URLSearchParams(period).toString()}`,
      ),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const selectPeriod = (next: { dateFrom: string; dateTo: string }) =>
    setSearchParams(next, { replace: true });
  const changeRange = (dates: null | [Dayjs | null, Dayjs | null]) => {
    if (!dates?.[0] || !dates[1]) return;
    const next = {
      dateFrom: dates[0].format('YYYY-MM-DD'),
      dateTo: dates[1].format('YYYY-MM-DD'),
    };
    if (validPeriod(next.dateFrom, next.dateTo)) selectPeriod(next);
  };

  return (
    <section className="statistics-page" aria-labelledby="statistics-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ЛИЧНЫЕ РЕЗУЛЬТАТЫ</span>
          <Typography.Title id="statistics-title" level={1}>
            Моя статистика
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Заказы, которые вы оформили, и их текущая стоимость.
          </Typography.Paragraph>
        </div>
      </div>

      <div className="statistics-period" aria-label="Период статистики">
        <div className="statistics-presets">
          <Button onClick={() => selectPeriod(defaultPeriod())}>
            Текущий месяц
          </Button>
          <Button onClick={() => selectPeriod(previousMonthPeriod())}>
            Прошлый месяц
          </Button>
        </div>
        <DatePicker.RangePicker
          value={[dayjs(period.dateFrom), dayjs(period.dateTo)]}
          onChange={changeRange}
          allowClear={false}
          format="DD.MM.YYYY"
          aria-label="Диапазон дат статистики"
        />
      </div>

      {query.isPending ? (
        <div className="statistics-loading">
          <Spin aria-label="Загрузка статистики" />
        </div>
      ) : query.isError ? (
        <Alert
          type="error"
          showIcon
          role="alert"
          message={query.error.message}
          action={
            <Button onClick={() => void query.refetch()}>Повторить</Button>
          }
        />
      ) : (
        <>
          <div className="statistics-summary">
            <Card>
              <Statistic
                title="Оформлено заказов"
                value={query.data.summary.orderCount}
                groupSeparator=" "
              />
            </Card>
            <Card>
              <Statistic
                title="Сумма оформленных заказов"
                value={money(query.data.summary.salesAmount)}
              />
              <div className="statistics-breakdown">
                Без учёта подъёма. Товары:{' '}
                {money(query.data.summary.productAmount)} · Услуги:{' '}
                {money(query.data.summary.serviceAmount)}
              </div>
            </Card>
            <Card>
              <Statistic
                title="Средний чек"
                value={money(query.data.summary.averageOrderAmount)}
              />
            </Card>
          </div>
          {query.data.summary.orderCount === 0 ? (
            <Card className="statistics-empty">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="За выбранный период заказов нет"
              />
            </Card>
          ) : (
            <SalesChart data={query.data.daily} />
          )}
          <Typography.Paragraph type="secondary" className="statistics-note">
            В статистике учитывается текущая стоимость всех договоров в ваших
            заказах по дате оформления. Изменение или удаление заказа влияет на
            итоговые значения.
          </Typography.Paragraph>
        </>
      )}
    </section>
  );
}
