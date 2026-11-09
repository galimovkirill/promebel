import {
  AnalyticsExportButton,
  analyticsExportParams,
} from './analytics-export';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Empty,
  Grid,
  Input,
  List,
  Select,
  Skeleton,
  Table,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type { CompanyBuyers, CompanyComposition } from '../../api/types';
import { russianPaginationItemRender } from '../../components/table-pagination';
import { formatOrderDate } from '../orders/order-date';
import { analyticsSearchParams } from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';
import type { AnalyticsDetailSelection } from './analytics-details';
import {
  analyticsChange,
  analyticsCount,
  analyticsKopecks,
  analyticsMoney,
  share,
} from './analytics-values';

type OpenDetails = (selection: AnalyticsDetailSelection) => void;
type Buyer = CompanyBuyers['data'][number];
type BuyerFilter = {
  segment?: 'first' | 'repeat';
  type?: 'individual' | 'legalEntity';
};
const CONTRACTS = {
  furniture: { label: 'Мебель', color: '#326b5b' },
  mattress: { label: 'Матрасы', color: '#92ac7e' },
  services: { label: 'Услуги', color: '#d5b77c' },
};
const SERVICES = {
  delivery: 'Доставка',
  assembly: 'Сборка',
  lifting: 'Подъём',
  other: 'Прочие услуги',
};
const ratio = (n: number, total: number) => share(String(n), String(total));
const barWidth = (amount: string, total: string) => {
  const whole = analyticsKopecks(total);
  return whole > 0n
    ? Number((analyticsKopecks(amount) * 10000n) / whole) / 100
    : 0;
};

function Buyers({
  filters,
  preset,
  openDetails,
}: {
  filters: AnalyticsFilters;
  preset: BuyerFilter;
  openDetails: OpenDetails;
}) {
  const mobile = Grid.useBreakpoint().md === false;
  const [page, setPage] = useState(1),
    [segment, setSegment] = useState(preset.segment ?? 'all'),
    [type, setType] = useState(preset.type ?? 'all'),
    [draft, setDraft] = useState(''),
    [search, setSearch] = useState('');
  const params = analyticsSearchParams(filters);
  params.set('page', String(page));
  params.set('pageSize', mobile ? '10' : '25');
  if (segment !== 'all') params.set('segment', segment);
  if (type !== 'all') params.set('type', type);
  if (search) params.set('search', search);
  const query = params.toString();
  const result = useQuery<CompanyBuyers>({
    queryKey: queryKeys.companyAnalyticsBuyers(query),
    queryFn: () => api(`/statistics/company/buyers?${query}`),
    retry: false,
  });
  const open = (r: Buyer) =>
    openDetails({
      title: `Заказы · ${r.name}`,
      view: 'orders',
      customerId: r.id,
    });
  const pagination = {
    current: page,
    pageSize: mobile ? 10 : 25,
    total: result.data?.total ?? 0,
    onChange: setPage,
    showSizeChanger: false,
    itemRender: russianPaginationItemRender,
    showTotal: (n: number) => `Покупателей: ${analyticsCount(n)}`,
  };
  return (
    <Card
      className="analytics-buyers"
      extra={
        <AnalyticsExportButton
          label="Экспорт покупателей CSV"
          path={`/statistics/company/buyers.csv?${query}`}
          disabled={!result.data || result.isError || result.data.total === 0}
        />
      }
      title={
        <Typography.Title level={2}>Покупатели за период</Typography.Title>
      }
    >
      <div className="analytics-buyer-controls">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(draft.trim());
            setPage(1);
          }}
        >
          <Input
            aria-label="Поиск покупателя в аналитике"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Имя или название"
            maxLength={255}
          />
          <Button htmlType="submit">Найти</Button>
        </form>
        <Select
          aria-label="Первичные и повторные покупатели"
          value={segment}
          onChange={(v) => {
            setSegment(v);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Все покупатели' },
            { value: 'first', label: 'Первичные' },
            { value: 'repeat', label: 'Повторные' },
          ]}
        />
        <Select
          aria-label="Тип покупателя в аналитике"
          value={type}
          onChange={(v) => {
            setType(v);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Все типы клиентов' },
            { value: 'individual', label: 'Физические лица' },
            { value: 'legalEntity', label: 'Юридические лица' },
          ]}
        />
      </div>
      {result.isPending ? (
        <Skeleton active />
      ) : result.isError ? (
        <Alert
          type="error"
          message="Не удалось загрузить покупателей"
          description={result.error.message}
          action={
            <Button onClick={() => void result.refetch()}>Повторить</Button>
          }
        />
      ) : (
        result.data && (
          <>
            <div className="analytics-detail-total">
              <span>Покупателей: {analyticsCount(result.data.total)}</span>
              <strong>
                Сумма заказов: {analyticsMoney(result.data.totalAmount)}
              </strong>
            </div>
            {mobile ? (
              <List
                dataSource={result.data.data}
                pagination={pagination}
                locale={{
                  emptyText: <Empty description="Нет подходящих покупателей" />,
                }}
                renderItem={(r) => (
                  <List.Item>
                    <div className="analytics-buyer-record">
                      <Button type="link" onClick={() => open(r)}>
                        {r.name}
                      </Button>
                      <span>
                        {r.type === 'individual'
                          ? 'Физическое лицо'
                          : 'Юридическое лицо'}{' '}
                        · {r.segment === 'first' ? 'Первичный' : 'Повторный'}
                      </span>
                      <strong>{analyticsMoney(r.salesAmount)}</strong>
                      <span>
                        Заказов: {analyticsCount(r.orderCount)} · средний чек:{' '}
                        {r.averageOrderAmount === null
                          ? '—'
                          : analyticsMoney(r.averageOrderAmount)}
                      </span>
                      <span>
                        Первый заказ: {formatOrderDate(r.firstOrderDate)}
                      </span>
                    </div>
                  </List.Item>
                )}
              />
            ) : (
              <Table
                rowKey="id"
                size="small"
                dataSource={result.data.data}
                pagination={pagination}
                scroll={{ x: 1000 }}
                locale={{
                  emptyText: <Empty description="Нет подходящих покупателей" />,
                }}
                columns={[
                  {
                    title: 'Покупатель',
                    dataIndex: 'name',
                    render: (name: string, r: Buyer) => (
                      <Button type="link" onClick={() => open(r)}>
                        {name}
                      </Button>
                    ),
                  },
                  {
                    title: 'Тип',
                    dataIndex: 'type',
                    render: (v: string) =>
                      v === 'individual'
                        ? 'Физическое лицо'
                        : 'Юридическое лицо',
                  },
                  {
                    title: 'Покупки',
                    dataIndex: 'segment',
                    render: (v: string) =>
                      v === 'first' ? 'Первичный' : 'Повторный',
                  },
                  {
                    title: 'Первый заказ',
                    dataIndex: 'firstOrderDate',
                    render: formatOrderDate,
                  },
                  {
                    title: 'Заказов за период',
                    dataIndex: 'orderCount',
                    align: 'right',
                  },
                  {
                    title: 'Сумма заказов',
                    dataIndex: 'salesAmount',
                    align: 'right',
                    render: analyticsMoney,
                  },
                  {
                    title: 'Средний чек',
                    dataIndex: 'averageOrderAmount',
                    align: 'right',
                    render: (v: string | null) =>
                      v === null ? '—' : analyticsMoney(v),
                  },
                ]}
              />
            )}
          </>
        )
      )}
    </Card>
  );
}

export function AnalyticsComposition({
  data,
  filters,
  openDetails,
}: {
  data: CompanyComposition;
  filters: AnalyticsFilters;
  openDetails: OpenDetails;
}) {
  const [buyerFilter, setBuyerFilter] = useState<BuyerFilter>({});
  const buyerRef = useRef<HTMLDivElement>(null);
  const showBuyers = (next: BuyerFilter) => {
    setBuyerFilter(next);
    buyerRef.current?.scrollIntoView({ block: 'start' });
  };
  const s = data.summary;
  const repeatChange = analyticsChange(
    String(s.buyerCount),
    data.comparisonSummary ? String(data.comparisonSummary.buyerCount) : null,
    false,
  );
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
  const quantity =
    s.mattressMissingDetailsCount > 0
      ? s.mattressKnownQuantity > 0
        ? `≥ ${analyticsCount(s.mattressKnownQuantity)}`
        : '—'
      : analyticsCount(s.mattressKnownQuantity);
  return (
    <div className="analytics-composition">
      <div className="analytics-composition-intro">
        <span className="eyebrow">КЛИЕНТЫ И СОСТАВ</span>
        <Typography.Title level={2}>
          Покупатели и состав заказов
        </Typography.Title>
      </div>
      <div className="analytics-composition-kpis">
        <Card className="analytics-composition-primary">
          <span>Покупателей с заказами</span>
          <strong>{analyticsCount(s.buyerCount)}</strong>
          <small>
            {repeatChange
              ? `${repeatChange.badge} · ${repeatChange.absolute}`
              : 'По привязанным клиентам'}
          </small>
        </Card>
        <Card>
          <span>Повторные покупатели</span>
          <strong>{ratio(s.repeatBuyerCount, s.buyerCount)}</strong>
          <small>
            {analyticsCount(s.repeatBuyerCount)} из{' '}
            {analyticsCount(s.buyerCount)} покупателей
          </small>
        </Card>
        <Card>
          <span>Матрасов, шт.</span>
          <strong>{quantity}</strong>
          <small>
            {s.mattressMissingDetailsCount > 0
              ? `Договоров без количества: ${analyticsCount(s.mattressMissingDetailsCount)}`
              : `Договоров: ${analyticsCount(s.mattressContractCount)}`}
          </small>
        </Card>
        <Card>
          <span>Заказы с платными услугами</span>
          <strong>{ratio(s.serviceOrderCount, s.orderCount)}</strong>
          <small>
            {analyticsCount(s.serviceOrderCount)} из{' '}
            {analyticsCount(s.orderCount)} заказов
          </small>
        </Card>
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
              <div className="analytics-buyer-segment-buttons">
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
                  <button
                    key={r.key}
                    onClick={() => showBuyers({ segment: r.key })}
                  >
                    <span>{r.label}</span>
                    <strong>{analyticsCount(r.count)}</strong>
                    <small>{ratio(r.count, s.buyerCount)}</small>
                  </button>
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
                  <button
                    key={r.key}
                    onClick={() => showBuyers({ type: r.key })}
                  >
                    <i style={{ background: r.color }} />
                    <span>
                      {r.label}
                      <strong>
                        {analyticsCount(r.count)} ·{' '}
                        {ratio(r.count, s.buyerCount)}
                      </strong>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <Empty description="Нет данных о типах покупателей" />
          )}
        </Card>
      </div>
      <div className="analytics-composition-grid">
        <Card
          className="analytics-contract-mix"
          title={
            <Typography.Title level={2}>Состав суммы заказов</Typography.Title>
          }
          extra={
            <div className="analytics-record-actions">
              <Typography.Text strong>
                {analyticsMoney(s.salesAmount)}
              </Typography.Text>
              <AnalyticsExportButton
                label="Экспорт состава заказов CSV"
                path={`/statistics/company/composition.csv?${analyticsExportParams(data.scope, { table: 'contracts' })}`}
                disabled={s.orderCount === 0}
              />
            </div>
          }
        >
          <div className="analytics-composition-bars">
            {data.mix.map((r) => (
              <button
                key={r.kind}
                onClick={() =>
                  openDetails({
                    title: `Заказы · ${CONTRACTS[r.kind].label}`,
                    view: 'orders',
                    kind: r.kind,
                  })
                }
              >
                <div>
                  <span>{CONTRACTS[r.kind].label}</span>
                  <strong>{analyticsMoney(r.amount)}</strong>
                </div>
                <div className="analytics-composition-track">
                  <i
                    style={{
                      width: `${barWidth(r.amount, s.salesAmount)}%`,
                      background: CONTRACTS[r.kind].color,
                    }}
                  />
                </div>
                <small>
                  {share(r.amount, s.salesAmount)} суммы · заказов:{' '}
                  {analyticsCount(r.orderCount)} · договоров:{' '}
                  {analyticsCount(r.contractCount)}
                </small>
              </button>
            ))}
          </div>
        </Card>
        <Card
          className="analytics-service-mix"
          title={
            <Typography.Title level={2}>Услуги в деталях</Typography.Title>
          }
          extra={
            <div className="analytics-record-actions">
              <Typography.Text strong>
                {analyticsMoney(data.serviceCoverage.lineAmount)}
              </Typography.Text>
              <AnalyticsExportButton
                label="Экспорт услуг CSV"
                path={`/statistics/company/composition.csv?${analyticsExportParams(data.scope, { table: 'services' })}`}
                disabled={s.orderCount === 0}
              />
            </div>
          }
        >
          <div className="analytics-composition-bars">
            {data.services
              .filter((r) => r.kind !== 'other')
              .map((r) => (
                <button
                  key={r.kind}
                  onClick={() =>
                    openDetails({
                      title: `Услуги · ${SERVICES[r.kind]}`,
                      view: 'orders',
                      kind: 'services',
                      serviceKind: r.kind,
                    })
                  }
                >
                  <div>
                    <span>{SERVICES[r.kind]}</span>
                    <strong>{analyticsMoney(r.amount)}</strong>
                  </div>
                  <div className="analytics-composition-track">
                    <i
                      style={{
                        width: `${barWidth(r.amount, data.serviceCoverage.lineAmount)}%`,
                        background: '#92ac7e',
                      }}
                    />
                  </div>
                  <small>
                    Заказов с ненулевой суммой: {analyticsCount(r.orderCount)}{' '}
                    из {analyticsCount(s.orderCount)} ·{' '}
                    {ratio(r.orderCount, s.orderCount)}
                  </small>
                </button>
              ))}
          </div>
        </Card>
      </div>
      {data.serviceCoverage.mismatchContractCount > 0 && (
        <Alert
          className="analytics-service-mismatch"
          type="warning"
          message={`Договоров с расхождениями по услугам: ${analyticsCount(data.serviceCoverage.mismatchContractCount)}`}
          description={`По договорам: ${analyticsMoney(data.serviceCoverage.contractAmount)}. По строкам: ${analyticsMoney(data.serviceCoverage.lineAmount)}. Разница: ${analyticsMoney(data.serviceCoverage.differenceAmount)}.`}
        />
      )}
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
                  <Button
                    type="link"
                    onClick={() =>
                      openDetails({
                        title: `Матрасы · ${v ?? 'Серия не указана'}`,
                        view: 'orders',
                        kind: 'mattress',
                        ...(v === null
                          ? { mattressDetails: 'unknown' as const }
                          : { mattressSeries: v }),
                      })
                    }
                  >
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
                  r: CompanyComposition['mattressSeries'][number],
                ) =>
                  r.quantity === null
                    ? r.knownQuantity > 0
                      ? `≥ ${analyticsCount(r.knownQuantity)}`
                      : 'Неизвестно'
                    : analyticsCount(r.quantity),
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
      </Card>
      <div id="analytics-buyers" ref={buyerRef}>
        <Buyers
          key={JSON.stringify(buyerFilter)}
          filters={filters}
          preset={buyerFilter}
          openDetails={openDetails}
        />
      </div>
    </div>
  );
}
