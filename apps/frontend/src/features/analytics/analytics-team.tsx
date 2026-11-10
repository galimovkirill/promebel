import {
  AnalyticsExportButton,
  analyticsExportParams,
  analyticsExportSort,
} from './analytics-export';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Grid,
  Input,
  List,
  Select,
  Skeleton,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type { CompanyTeam } from '../../api/types';
import { russianPaginationItemRender } from '../../components/table-pagination';
import { analyticsSearchParams } from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';
import type { AnalyticsDetailSelection } from './analytics-details';
import { AnalyticsTrend } from './analytics-trend';
import {
  analyticsChange,
  analyticsCount,
  analyticsKopecks,
  analyticsMoney,
  analyticsRange,
  share,
} from './analytics-values';

type Showroom = CompanyTeam['showrooms'][number];
type Creator = CompanyTeam['creators'][number];
type OpenDetails = (selection: AnalyticsDetailSelection) => void;
const moneySort = (a: string, b: string) => {
  const x = analyticsKopecks(a),
    y = analyticsKopecks(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

function Change({
  current,
  previous,
}: {
  current: string;
  previous: string | null;
}) {
  const change = analyticsChange(current, previous, true);
  return change ? (
    <span
      className={`analytics-team-change ${change.positive ? 'positive' : 'negative'}`}
    >
      <span>{change.badge}</span>
      <small>{change.absolute}</small>
    </span>
  ) : (
    <span className="analytics-team-muted">—</span>
  );
}

function TeamSummary({ data }: { data: CompanyTeam }) {
  return (
    <div className="analytics-team-summary">
      {[
        [
          'Сумма заказов',
          analyticsMoney(data.summary.salesAmount),
          `Групп салонов: ${analyticsCount(data.showrooms.length)}`,
        ],
        [
          'Оформлено заказов',
          analyticsCount(data.summary.orderCount),
          'Мебель, матрасы и услуги · по дате заказа',
        ],
        [
          'Средний чек',
          data.summary.averageOrderAmount === null
            ? '—'
            : analyticsMoney(data.summary.averageOrderAmount),
          'Сумма договоров / количество заказов',
        ],
      ].map(([label, value, hint]) => (
        <Card key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          <small>{hint}</small>
        </Card>
      ))}
    </div>
  );
}

function Creators({
  data,
  openDetails,
}: {
  data: CompanyTeam;
  openDetails: OpenDetails;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ sort: 'amount', direction: 'desc' });
  const mobile = Grid.useBreakpoint().md === false;
  const rows = data.creators.filter((u) =>
    u.name
      .toLocaleLowerCase('ru-RU')
      .includes(search.trim().toLocaleLowerCase('ru-RU')),
  );
  const open = (row: Creator) =>
    openDetails({
      title: `Заказы · ${row.name}`,
      view: 'orders',
      creatorId: row.id,
    });
  const pagination = {
    pageSize: mobile ? 5 : 10,
    showSizeChanger: false,
    itemRender: russianPaginationItemRender,
    showTotal: (n: number) => `Сотрудников: ${analyticsCount(n)}`,
  };
  const name = (row: Creator) => (
    <div className="analytics-team-person">
      <Button type="link" onClick={() => open(row)}>
        {row.name}
      </Button>
      <span>{row.role === 'admin' ? 'Администратор' : 'Дизайнер'}</span>
    </div>
  );
  return (
    <Card
      className="analytics-team-creators"
      extra={
        <AnalyticsExportButton
          label="Экспорт сотрудников CSV"
          path={`/statistics/company/team.csv?${analyticsExportParams(data.scope, { table: 'creators', search: search.trim(), ...(mobile ? { sort: 'amount', direction: 'desc' } : sort) })}`}
          disabled={rows.length === 0}
        />
      }
      title={
        <Typography.Title level={2}>
          Сотрудники · по создателю заказа
        </Typography.Title>
      }
    >
      <div className="analytics-team-table-heading">
        <Input
          allowClear
          aria-label="Поиск создателя в таблице"
          placeholder="Найти сотрудника"
          maxLength={767}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {mobile ? (
        <List
          dataSource={rows}
          pagination={pagination}
          locale={{
            emptyText: <Empty description="Нет подходящих сотрудников" />,
          }}
          renderItem={(row) => (
            <List.Item>
              <div className="analytics-team-creator-record">
                {name(row)}
                <strong>{analyticsMoney(row.metrics.salesAmount)}</strong>
                <span>
                  Заказов: {analyticsCount(row.metrics.orderCount)} · салонов:{' '}
                  {analyticsCount(row.showroomCount)}
                </span>
                <span>
                  Средний чек:{' '}
                  {row.metrics.averageOrderAmount === null
                    ? '—'
                    : analyticsMoney(row.metrics.averageOrderAmount)}
                </span>
                <span>
                  Доля:{' '}
                  {share(row.metrics.salesAmount, data.summary.salesAmount)}
                </span>
                {data.comparisonSummary && (
                  <Change
                    current={row.metrics.salesAmount}
                    previous={row.comparison?.salesAmount ?? null}
                  />
                )}
              </div>
            </List.Item>
          )}
        />
      ) : (
        <Table
          rowKey="id"
          dataSource={rows}
          onChange={(_p, _f, sorter) =>
            setSort(
              analyticsExportSort(Array.isArray(sorter) ? sorter[0] : sorter),
            )
          }
          pagination={pagination}
          scroll={{ x: 1000 }}
          showSorterTooltip={false}
          locale={{
            emptyText: <Empty description="Нет подходящих сотрудников" />,
          }}
          columns={[
            {
              title: 'Сотрудник',
              key: 'name',
              render: (_: unknown, row: Creator) => name(row),
              sorter: (a, b) => a.name.localeCompare(b.name, 'ru'),
            },
            {
              title: 'Заказов',
              key: 'count',
              align: 'right',
              render: (_: unknown, r: Creator) =>
                analyticsCount(r.metrics.orderCount),
              sorter: (a, b) => a.metrics.orderCount - b.metrics.orderCount,
            },
            {
              title: 'Сумма заказов',
              key: 'amount',
              align: 'right',
              render: (_: unknown, r: Creator) => (
                <strong>{analyticsMoney(r.metrics.salesAmount)}</strong>
              ),
              sorter: (a, b) =>
                moneySort(a.metrics.salesAmount, b.metrics.salesAmount),
            },
            {
              title: 'Средний чек',
              key: 'average',
              align: 'right',
              render: (_: unknown, r: Creator) =>
                r.metrics.averageOrderAmount === null
                  ? '—'
                  : analyticsMoney(r.metrics.averageOrderAmount),
              sorter: (a, b) =>
                moneySort(
                  a.metrics.averageOrderAmount ?? '0',
                  b.metrics.averageOrderAmount ?? '0',
                ),
            },
            {
              title: 'Доля суммы',
              key: 'share',
              align: 'right',
              render: (_: unknown, r: Creator) =>
                share(r.metrics.salesAmount, data.summary.salesAmount),
            },
            {
              title: 'Салонов',
              key: 'showroomCount',
              dataIndex: 'showroomCount',
              align: 'right',
              sorter: (a, b) => a.showroomCount - b.showroomCount,
            },
            ...(data.comparisonSummary
              ? [
                  {
                    title: 'Изменение суммы',
                    key: 'change',
                    render: (_: unknown, r: Creator) => (
                      <Change
                        current={r.metrics.salesAmount}
                        previous={r.comparison?.salesAmount ?? null}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
    </Card>
  );
}

function ShowroomDrilldown({
  showroom,
  filters,
  openDetails,
  onClose,
}: {
  showroom: Showroom;
  filters: AnalyticsFilters;
  openDetails: OpenDetails;
  onClose: () => void;
}) {
  const scoped = { ...filters, showroomIds: [showroom.id ?? 'unassigned'] };
  const query = analyticsSearchParams(scoped).toString();
  const result = useQuery<CompanyTeam>({
    queryKey: queryKeys.companyAnalyticsTeam(query),
    queryFn: () => api(`/statistics/company/team?${query}`),
    retry: false,
  });
  const data = result.data;
  const mobile = Grid.useBreakpoint().md === false;
  const open: OpenDetails = (selection) =>
    openDetails({ ...selection, showroomId: showroom.id ?? 'unassigned' });
  return (
    <Drawer
      title={`Салон · ${showroom.name}`}
      open
      onClose={onClose}
      width={mobile ? '100%' : 1120}
      className="analytics-team-drawer"
      closable={{ 'aria-label': 'Закрыть анализ салона' }}
    >
      <div className="analytics-team-drill-heading">
        <Typography.Paragraph type="secondary">
          {analyticsRange(filters.dateFrom, filters.dateTo)} · с учётом
          выбранных создателей
          {showroom.id && !showroom.isActive ? ' · архивный салон' : ''}
        </Typography.Paragraph>
        <Button
          type="primary"
          onClick={() =>
            open({ title: `Заказы · ${showroom.name}`, view: 'orders' })
          }
        >
          Открыть заказы салона
        </Button>
      </div>
      {result.isPending ? (
        <Skeleton active />
      ) : result.isError ? (
        <Alert
          type="error"
          message="Не удалось загрузить анализ салона"
          description={result.error.message}
          action={
            <Button onClick={() => void result.refetch()}>Повторить</Button>
          }
        />
      ) : (
        data && (
          <>
            <TeamSummary data={data} />
            <div className="analytics-overview-grid analytics-team-trend">
              <AnalyticsTrend data={data} openDetails={open} />
            </div>
            <Creators key={query} data={data} openDetails={open} />
          </>
        )
      )}
    </Drawer>
  );
}

export function AnalyticsShowrooms({
  data,
  filters,
  openDetails,
}: {
  data: CompanyTeam;
  filters: AnalyticsFilters;
  openDetails: OpenDetails;
}) {
  const mobile = Grid.useBreakpoint().md === false;
  const [showroomSort, setShowroomSort] = useState({
    sort: 'amount',
    direction: 'desc',
  });
  const [focused, setFocused] = useState<Showroom | null>(null);
  const mobileRows = [...data.showrooms].sort((a, b) => {
    const order =
      showroomSort.sort === 'name'
        ? a.name.localeCompare(b.name, 'ru')
        : showroomSort.sort === 'count'
          ? a.metrics.orderCount - b.metrics.orderCount
          : showroomSort.sort === 'average'
            ? moneySort(
                a.metrics.averageOrderAmount ?? '0',
                b.metrics.averageOrderAmount ?? '0',
              )
            : moneySort(a.metrics.salesAmount, b.metrics.salesAmount);
    return showroomSort.direction === 'asc' ? order : -order;
  });
  const label = (row: Showroom) => (
    <>
      <span>{row.name}</span>
      {row.id && !row.isActive && <Tag>Архив</Tag>}
    </>
  );
  return (
    <>
      <Card
        className="analytics-team-showrooms"
        extra={
          <AnalyticsExportButton
            label="Экспорт салонов CSV"
            path={`/statistics/company/team.csv?${analyticsExportParams(data.scope, { table: 'showrooms', ...showroomSort })}`}
            disabled={data.showrooms.length === 0}
          />
        }
        title={
          <Typography.Title level={2}>Показатели салонов</Typography.Title>
        }
      >
        {mobile ? (
          <>
            <Select
              className="analytics-record-sort"
              aria-label="Сортировка салонов"
              value={`${showroomSort.sort}:${showroomSort.direction}`}
              onChange={(value) => {
                const [sort, direction] = value.split(':');
                setShowroomSort({ sort, direction });
              }}
              options={[
                ['amount', 'Сумма'],
                ['count', 'Заказов'],
                ['name', 'Название'],
                ['average', 'Средний чек'],
              ].flatMap(([sort, label]) =>
                ['desc', 'asc'].map((direction) => ({
                  value: `${sort}:${direction}`,
                  label: `${label}: ${direction === 'asc' ? 'по возрастанию' : 'по убыванию'}`,
                })),
              )}
            />
            <List
              dataSource={mobileRows}
              locale={{
                emptyText: <Empty description="Нет салонов в выборке" />,
              }}
              renderItem={(row) => (
                <List.Item>
                  <div className="analytics-mobile-record">
                    <Button type="link" onClick={() => setFocused(row)}>
                      {label(row)}
                    </Button>
                    <strong>{analyticsMoney(row.metrics.salesAmount)}</strong>
                    <span>
                      Заказов: {analyticsCount(row.metrics.orderCount)}
                    </span>
                    <details>
                      <summary>Другие показатели</summary>
                      <span>
                        Средний чек:{' '}
                        {row.metrics.averageOrderAmount === null
                          ? '—'
                          : analyticsMoney(row.metrics.averageOrderAmount)}
                      </span>
                      <span>
                        Доля суммы:{' '}
                        {share(
                          row.metrics.salesAmount,
                          data.summary.salesAmount,
                        )}
                      </span>
                      {data.comparisonSummary && (
                        <Change
                          current={row.metrics.salesAmount}
                          previous={row.comparison?.salesAmount ?? null}
                        />
                      )}
                    </details>
                  </div>
                </List.Item>
              )}
            />
          </>
        ) : (
          <>
            <Typography.Paragraph
              type="secondary"
              className="analytics-team-scroll-note"
            >
              Таблица прокручивается по горизонтали.
            </Typography.Paragraph>
            <div
              role="region"
              aria-label="Таблица показателей салонов"
              tabIndex={0}
            >
              <Table
                rowKey={(r) => r.id ?? 'unassigned'}
                dataSource={data.showrooms}
                onChange={(_p, _f, sorter) =>
                  setShowroomSort(
                    analyticsExportSort(
                      Array.isArray(sorter) ? sorter[0] : sorter,
                    ),
                  )
                }
                pagination={false}
                scroll={{ x: 950 }}
                showSorterTooltip={false}
                locale={{
                  emptyText: <Empty description="Нет салонов в выборке" />,
                }}
                columns={[
                  {
                    title: 'Салон',
                    key: 'name',
                    render: (_: unknown, r: Showroom) => (
                      <Button type="link" onClick={() => setFocused(r)}>
                        {label(r)}
                      </Button>
                    ),
                    sorter: (a, b) => a.name.localeCompare(b.name, 'ru'),
                  },
                  {
                    title: 'Заказов',
                    key: 'count',
                    align: 'right',
                    render: (_: unknown, r: Showroom) =>
                      analyticsCount(r.metrics.orderCount),
                    sorter: (a, b) =>
                      a.metrics.orderCount - b.metrics.orderCount,
                  },
                  {
                    title: 'Сумма заказов',
                    key: 'amount',
                    align: 'right',
                    render: (_: unknown, r: Showroom) => (
                      <strong>{analyticsMoney(r.metrics.salesAmount)}</strong>
                    ),
                    sorter: (a, b) =>
                      moneySort(a.metrics.salesAmount, b.metrics.salesAmount),
                  },
                  {
                    title: 'Средний чек',
                    key: 'average',
                    align: 'right',
                    render: (_: unknown, r: Showroom) =>
                      r.metrics.averageOrderAmount === null
                        ? '—'
                        : analyticsMoney(r.metrics.averageOrderAmount),
                    sorter: (a, b) =>
                      moneySort(
                        a.metrics.averageOrderAmount ?? '0',
                        b.metrics.averageOrderAmount ?? '0',
                      ),
                  },
                  {
                    title: 'Доля суммы',
                    key: 'share',
                    align: 'right',
                    render: (_: unknown, r: Showroom) =>
                      share(r.metrics.salesAmount, data.summary.salesAmount),
                  },
                  ...(data.comparisonSummary
                    ? [
                        {
                          title: 'Изменение суммы',
                          key: 'change',
                          render: (_: unknown, r: Showroom) => (
                            <Change
                              current={r.metrics.salesAmount}
                              previous={r.comparison?.salesAmount ?? null}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          </>
        )}
      </Card>
      {focused && (
        <ShowroomDrilldown
          key={focused.id ?? 'unassigned'}
          showroom={focused}
          filters={filters}
          openDetails={openDetails}
          onClose={() => setFocused(null)}
        />
      )}
    </>
  );
}

export function AnalyticsTeam({
  data,
  filters,
  openDetails,
}: {
  data: CompanyTeam;
  filters: AnalyticsFilters;
  openDetails: OpenDetails;
}) {
  return (
    <div id="analytics-team" tabIndex={-1} className="analytics-team">
      <div className="analytics-team-intro">
        <div>
          <span className="eyebrow">СОТРУДНИКИ</span>
          <Typography.Title level={2}>
            Вклад сотрудников в общие результаты
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Заказы по дате оформления. Все показатели учитывают выбранные
            фильтры.
          </Typography.Paragraph>
        </div>
        <span className="analytics-team-period">
          {analyticsRange(filters.dateFrom, filters.dateTo)}
        </span>
      </div>
      {data.summary.orderCount === 0 && (
        <Alert
          type="info"
          message="Нет заказов за выбранный период"
          description="Сотрудники остаются в списке с нулевыми показателями. Сравнение доступно, если за предыдущий период есть данные."
        />
      )}
      <Creators data={data} openDetails={openDetails} />
    </div>
  );
}
