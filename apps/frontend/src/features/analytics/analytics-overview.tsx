import { Card, Empty, Typography } from 'antd';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
} from 'recharts';
import type { CompanyOverview } from '../../api/types';
import type { AnalyticsDetailSelection } from './analytics-details';
import {
  analyticsChange,
  analyticsCount,
  analyticsMoney,
  share,
} from './analytics-values';

const mixKinds = [
  { kind: 'cabinetFurniture', label: 'Корпусная мебель', color: '#326b5b' },
  { kind: 'bed', label: 'Кровати', color: '#6b82a8' },
  { kind: 'mattress', label: 'Матрасы', color: '#92ac7e' },
  { kind: 'services', label: 'Услуги', color: '#d5b77c' },
] as const;
type OpenDetails = (selection: AnalyticsDetailSelection) => void;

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
      title: 'Поступления',
      value: current.receiptsAmount,
      previous: old?.receiptsAmount ?? null,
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
          </button>
        );
      })}
    </div>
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
        kind:
          entry.kind === 'cabinetFurniture' || entry.kind === 'bed'
            ? 'furniture'
            : entry.kind,
        ...(entry.kind === 'cabinetFurniture' || entry.kind === 'bed'
          ? { productType: entry.kind }
          : {}),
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
        Корпусная мебель, кровати, матрасы и услуги — суммы договоров.
      </Typography.Paragraph>
      {Number(data.summary.salesAmount) > 0 ? (
        <div className="analytics-mix-content">
          <div
            className="analytics-donut"
            role="img"
            aria-label="Кольцевая диаграмма суммы заказов по типам изделий и видам договоров"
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
        <Mix data={data} openDetails={openDetails} />
      </div>
    </>
  );
}
