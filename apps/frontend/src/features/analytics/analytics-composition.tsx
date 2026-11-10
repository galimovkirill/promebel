import {
  AnalyticsExportButton,
  analyticsExportParams,
} from './analytics-export';
import {
  Alert,
  Button,
  Card,
  Empty,
  Grid,
  List,
  Table,
  Typography,
} from 'antd';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { CompanyComposition } from '../../api/types';
import { russianPaginationItemRender } from '../../components/table-pagination';
import { formatOrderDate } from '../orders/order-date';
import type { AnalyticsFilters } from './analytics-filters';
import type { AnalyticsDetailSelection } from './analytics-details';
import { analyticsCount, analyticsMoney, share } from './analytics-values';

type OpenDetails = (selection: AnalyticsDetailSelection) => void;
const ratio = (n: number, total: number) => share(String(n), String(total));
export function AnalyticsComposition({
  data,
  filters,
  openDetails,
}: {
  data: CompanyComposition;
  filters: AnalyticsFilters;
  openDetails: OpenDetails;
}) {
  const mobile = Grid.useBreakpoint().md === false;
  const openSeries = (series: string | null) =>
    openDetails({
      title: `Матрасы · ${series ?? 'Серия не указана'}`,
      view: 'orders',
      kind: 'mattress',
      ...(series === null
        ? { mattressDetails: 'unknown' as const }
        : { mattressSeries: series }),
    });
  const quantity = (row: CompanyComposition['mattressSeries'][number]) =>
    row.quantity === null
      ? row.knownQuantity > 0
        ? `≥ ${analyticsCount(row.knownQuantity)}`
        : 'Неизвестно'
      : analyticsCount(row.quantity);
  const s = data.summary;
  const typeRows = [
    {
      key: 'individual' as const,
      label: 'Физические лица',
      count: s.individualBuyerCount,
      color: '#326b5b',
    },
    {
      key: 'legalEntity' as const,
      label: 'Юридические лица',
      count: s.legalEntityBuyerCount,
      color: '#d5b77c',
    },
  ];
  return (
    <div className="analytics-composition">
      <div className="analytics-composition-intro">
        <span className="eyebrow">КЛИЕНТЫ И СОСТАВ</span>
        <Typography.Title level={2}>
          Покупатели и состав заказов
        </Typography.Title>
      </div>
      {s.withoutCustomerOrderCount > 0 && (
        <Alert
          type="warning"
          message={`Без привязанного клиента: ${analyticsCount(s.withoutCustomerOrderCount)} из ${analyticsCount(s.orderCount)} заказов`}
          action={
            <Button
              onClick={() =>
                openDetails({
                  title: 'Заказы без привязанного клиента',
                  view: 'withoutCustomer',
                })
              }
            >
              Посмотреть заказы
            </Button>
          }
        />
      )}
      <div className="analytics-composition-grid">
        <Card
          className="analytics-buyer-segments"
          title={
            <Typography.Title level={2}>Первичные и повторные</Typography.Title>
          }
        >
          <Typography.Paragraph type="secondary">
            Повторные — покупали до {formatOrderDate(filters.dateFrom)}, во всех
            салонах.
          </Typography.Paragraph>
          {s.buyerCount ? (
            <>
              <div className="analytics-buyer-split" aria-hidden="true">
                <i
                  style={{
                    width: `${(s.firstBuyerCount / s.buyerCount) * 100}%`,
                  }}
                />
                <i
                  style={{
                    width: `${(s.repeatBuyerCount / s.buyerCount) * 100}%`,
                  }}
                />
              </div>
              <div className="analytics-buyer-segments-summary">
                {[
                  {
                    key: 'first' as const,
                    label: 'Первичные',
                    count: s.firstBuyerCount,
                  },
                  {
                    key: 'repeat' as const,
                    label: 'Повторные',
                    count: s.repeatBuyerCount,
                  },
                ].map((r) => (
                  <div key={r.key}>
                    <span>{r.label}</span>
                    <strong>{analyticsCount(r.count)}</strong>
                    <small>{ratio(r.count, s.buyerCount)}</small>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Empty description="Нет покупателей с привязанными заказами" />
          )}
          <Typography.Paragraph
            type="secondary"
            className="analytics-buyer-coverage"
          >
            Заказов с клиентом: {analyticsCount(s.linkedOrderCount)} из{' '}
            {analyticsCount(s.orderCount)}. Повторные покупки в том же периоде
            не меняют группу покупателя.
          </Typography.Paragraph>
        </Card>
        <Card
          className="analytics-buyer-types"
          title={
            <Typography.Title level={2}>Типы покупателей</Typography.Title>
          }
        >
          {s.buyerCount ? (
            <div className="analytics-buyer-type-chart">
              <div
                className="analytics-buyer-donut"
                role="img"
                aria-label={`Покупатели: физических лиц ${s.individualBuyerCount}, юридических лиц ${s.legalEntityBuyerCount}`}
              >
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={typeRows}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={54}
                      outerRadius={74}
                      isAnimationActive={false}
                    >
                      {typeRows.map((r) => (
                        <Cell key={r.key} fill={r.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => analyticsCount(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="analytics-buyer-donut-total">
                  <strong>{analyticsCount(s.buyerCount)}</strong>
                  <small>покупателей</small>
                </div>
              </div>
              <div className="analytics-buyer-type-legend">
                {typeRows.map((r) => (
                  <div key={r.key}>
                    <i style={{ background: r.color }} />
                    <span>
                      {r.label}
                      <strong>
                        {analyticsCount(r.count)} ·{' '}
                        {ratio(r.count, s.buyerCount)}
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <Empty description="Нет данных о типах покупателей" />
          )}
        </Card>
      </div>
      <Card
        className="analytics-mattress-series"
        title={<Typography.Title level={2}>Матрасы по сериям</Typography.Title>}
        extra={
          <div className="analytics-record-actions">
            <Typography.Text type="secondary">
              Заказов с матрасами: {analyticsCount(s.mattressOrderCount)} из{' '}
              {analyticsCount(s.orderCount)} ·{' '}
              {ratio(s.mattressOrderCount, s.orderCount)}
            </Typography.Text>
            <AnalyticsExportButton
              label="Экспорт серий матрасов CSV"
              path={`/statistics/company/composition.csv?${analyticsExportParams(data.scope, { table: 'mattressSeries' })}`}
              disabled={data.mattressSeries.length === 0}
            />
          </div>
        }
      >
        {mobile ? (
          <List
            dataSource={data.mattressSeries}
            pagination={{
              pageSize: 10,
              showSizeChanger: false,
              itemRender: russianPaginationItemRender,
            }}
            locale={{
              emptyText: (
                <Empty description="Нет договоров на матрасы за период" />
              ),
            }}
            renderItem={(row) => (
              <List.Item>
                <div className="analytics-mobile-record">
                  <Button type="link" onClick={() => openSeries(row.series)}>
                    {row.series ?? 'Серия не указана'}
                  </Button>
                  <strong>{analyticsMoney(row.amount)}</strong>
                  <span>Количество, шт.: {quantity(row)}</span>
                  <details>
                    <summary>Другие показатели</summary>
                    <span>
                      Средняя цена за шт.:{' '}
                      {row.averageUnitAmount === null
                        ? '—'
                        : analyticsMoney(row.averageUnitAmount)}
                    </span>
                    <span>
                      Без количества: {analyticsCount(row.missingDetailsCount)}
                    </span>
                  </details>
                </div>
              </List.Item>
            )}
          />
        ) : (
          <div role="region" aria-label="Таблица серий матрасов" tabIndex={0}>
            <Table
              rowKey={(r) => r.series ?? 'unknown'}
              size="small"
              dataSource={data.mattressSeries}
              pagination={{
                pageSize: 10,
                showSizeChanger: false,
                itemRender: russianPaginationItemRender,
              }}
              scroll={{ x: 750 }}
              locale={{
                emptyText: (
                  <Empty description="Нет договоров на матрасы за период" />
                ),
              }}
              columns={[
                {
                  title: 'Серия',
                  dataIndex: 'series',
                  render: (v: string | null) => (
                    <Button type="link" onClick={() => openSeries(v)}>
                      {v ?? 'Серия не указана'}
                    </Button>
                  ),
                },
                {
                  title: 'Количество, шт.',
                  key: 'quantity',
                  align: 'right',
                  render: (
                    _: unknown,
                    row: CompanyComposition['mattressSeries'][number],
                  ) => quantity(row),
                },
                {
                  title: 'Сумма',
                  dataIndex: 'amount',
                  align: 'right',
                  render: analyticsMoney,
                },
                {
                  title: 'Средняя цена за шт.',
                  dataIndex: 'averageUnitAmount',
                  align: 'right',
                  render: (v: string | null) =>
                    v === null ? '—' : analyticsMoney(v),
                },
                {
                  title: 'Без количества',
                  dataIndex: 'missingDetailsCount',
                  align: 'right',
                },
              ]}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
