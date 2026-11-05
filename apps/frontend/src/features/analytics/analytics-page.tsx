import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Collapse,
  Drawer,
  Empty,
  Grid,
  Skeleton,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type {
  CompanyAnalyticsFoundation,
  CompanyOverview,
  CompanyTeam,
  CompanyPayments,
  CompanyComposition,
} from '../../api/types';
import { AnalyticsOverview } from './analytics-overview';
import { AnalyticsTeam } from './analytics-team';
import { AnalyticsPayments } from './analytics-payments';
import { AnalyticsComposition } from './analytics-composition';
import { AnalyticsDetails } from './analytics-details';
import type { AnalyticsDetailSelection } from './analytics-details';
import { formatOrderDate } from '../orders/order-date';
import {
  analyticsSearchParams,
  AnalyticsFilterForm,
  defaultAnalyticsFilters,
  readAnalyticsFilters,
} from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';

const count = (value: number) => new Intl.NumberFormat('ru-RU').format(value);
const range = (period: { dateFrom: string; dateTo: string }) =>
  `${formatOrderDate(period.dateFrom)} — ${formatOrderDate(period.dateTo)}`;

function Coverage({ data }: { data: CompanyAnalyticsFoundation }) {
  const c = data.coverage;
  return (
    <>
      <Card className="analytics-coverage" title="Проверка заполнения">
        <Typography.Paragraph type="secondary">
          Привязки и состав — по заказам выбранного периода. Платежи — по дате
          платежа, включая заказы прошлых периодов.
        </Typography.Paragraph>
        {c.orderCount === 0 && (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Для проверки заполнения нет заказов за период"
          />
        )}
        <dl className="analytics-coverage-grid">
          {[
            [
              'Проверено заказов',
              count(c.orderCount),
              `Период: ${range(data.scope.period)}`,
            ],
            ['Без салона', count(c.withoutShowroom), 'Остаются в общих итогах'],
            [
              'Без привязанного клиента',
              count(c.withoutCustomer),
              'Не участвуют в анализе покупателей',
            ],
            [
              'Рассрочки без графика',
              `${count(c.withoutSchedule)} из ${count(c.installmentPlanCount)}`,
              'Не участвуют в расчёте просрочки по датам',
            ],
            [
              'Расхождения в суммах услуг',
              count(c.serviceMismatchCount),
              'Сумма договора отличается от суммы строк',
            ],
            [
              'Матрасы без подробностей',
              count(c.mattressMissingDetailsCount),
              'Недоступны количество и серия',
            ],
            [
              'Договоры с нулевой суммой',
              count(c.zeroValueContractCount),
              'Нулевая сумма сама по себе не означает ошибку',
            ],
            [
              'Платежи без способа оплаты',
              `${count(c.withoutPaymentMethod)} из ${count(c.paymentCount)}`,
              'Поступления и возвраты выбранного периода',
            ],
          ].map(([label, value, hint]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
              <p>{hint}</p>
            </div>
          ))}
        </dl>
        <Typography.Paragraph className="analytics-history" type="secondary">
          {c.firstOrderDate && c.lastOrderDate
            ? `Доступная история заказов: ${formatOrderDate(c.firstOrderDate)} — ${formatOrderDate(c.lastOrderDate)}. С учётом салонов и создателей, без ограничения периодом.`
            : 'Для выбранных салонов и создателей история заказов отсутствует.'}
        </Typography.Paragraph>
      </Card>
    </>
  );
}

export function AnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const view =
    params.get('view') === 'composition'
      ? 'composition'
      : params.get('view') === 'payments'
        ? 'payments'
        : params.get('view') === 'team'
          ? 'team'
          : 'overview';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detail, setDetail] = useState<AnalyticsDetailSelection | null>(null);
  const screens = Grid.useBreakpoint();
  const mobile = screens.md === false;
  let filters: AnalyticsFilters = defaultAnalyticsFilters();
  let urlError: string | null = null;
  try {
    filters = readAnalyticsFilters(params);
  } catch (error) {
    urlError = (error as Error).message;
  }
  const query = analyticsSearchParams(filters).toString();
  const overviewResult = useQuery<CompanyOverview>({
    queryKey: queryKeys.companyAnalyticsOverview(query),
    queryFn: () => api(`/statistics/company/overview?${query}`),
    enabled: !urlError && view === 'overview',
    retry: false,
    placeholderData: (previous) => previous,
  });
  const teamResult = useQuery<CompanyTeam>({
    queryKey: queryKeys.companyAnalyticsTeam(query),
    queryFn: () => api(`/statistics/company/team?${query}`),
    enabled: !urlError && view === 'team',
    retry: false,
    placeholderData: (previous) => previous,
  });
  const paymentsResult = useQuery<CompanyPayments>({
    queryKey: queryKeys.companyAnalyticsPayments(query),
    queryFn: () => api(`/statistics/company/payments?${query}`),
    enabled: !urlError && view === 'payments',
    retry: false,
    placeholderData: (previous) => previous,
  });
  const compositionResult = useQuery<CompanyComposition>({
    queryKey: queryKeys.companyAnalyticsComposition(query),
    queryFn: () => api(`/statistics/company/composition?${query}`),
    enabled: !urlError && view === 'composition',
    retry: false,
    placeholderData: (previous) => previous,
  });
  const result =
    view === 'composition'
      ? compositionResult
      : view === 'payments'
        ? paymentsResult
        : view === 'team'
          ? teamResult
          : overviewResult;
  const data = result.data;
  const apply = (next: AnalyticsFilters) => {
    setDetail(null);
    const nextParams = analyticsSearchParams(next);
    if (view !== 'overview') nextParams.set('view', view);
    setParams(nextParams);
    setFiltersOpen(false);
  };
  const reset = () => apply(defaultAnalyticsFilters());
  const filterForm = (
    <AnalyticsFilterForm
      key={params.toString()}
      initial={filters}
      options={data?.options}
      onApply={apply}
      onReset={reset}
    />
  );
  const selectedCount = filters.showroomIds.length + filters.creatorIds.length;
  return (
    <div className="analytics-page">
      <header className="analytics-heading">
        <div>
          <span className="eyebrow">ОБЗОР КОМПАНИИ</span>
          <Typography.Title level={1}>Аналитика</Typography.Title>
          <Typography.Paragraph type="secondary">
            Заказы, поступления и работа салонов
          </Typography.Paragraph>
        </div>
      </header>
      {urlError && (
        <Alert
          type="warning"
          showIcon
          message="Проверьте фильтры в адресе страницы"
          description={
            <Space direction="vertical">
              <span>{urlError}</span>
              <Button onClick={reset}>Сбросить фильтры</Button>
            </Space>
          }
        />
      )}
      <section className="analytics-filters" aria-label="Фильтры аналитики">
        {mobile ? (
          <Button block onClick={() => setFiltersOpen(true)}>
            Фильтры{selectedCount ? ` · ${selectedCount}` : ''}
          </Button>
        ) : (
          filterForm
        )}
      </section>
      {mobile && (
        <Drawer
          className="analytics-filter-drawer"
          closable={{ 'aria-label': 'Закрыть фильтры' }}
          title="Фильтры аналитики"
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          width="100%"
          closeIcon={<span aria-label="Закрыть фильтры">×</span>}
        >
          {filterForm}
        </Drawer>
      )}
      <section className="analytics-scope" aria-label="Период сравнения">
        {!urlError && data && !result.isPlaceholderData && (
          <Typography.Text type="secondary">
            {data.scope.comparisonPeriod
              ? `Сравнение: ${range(data.scope.comparisonPeriod)}`
              : 'Без сравнения'}
          </Typography.Text>
        )}
      </section>
      <nav className="analytics-view-nav" aria-label="Разделы аналитики">
        {(
          [
            { id: 'overview', label: 'Обзор' },
            { id: 'team', label: 'Салоны и сотрудники' },
            { id: 'payments', label: 'Оплаты и рассрочки' },
            { id: 'composition', label: 'Клиенты и состав' },
          ] as const
        ).map((tab) => {
          const nextParams = new URLSearchParams(params);
          if (tab.id === 'overview') nextParams.delete('view');
          else nextParams.set('view', tab.id);
          return (
            <Link
              key={tab.id}
              to={`?${nextParams}`}
              aria-current={view === tab.id ? 'page' : undefined}
              onClick={() => setDetail(null)}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {result.isError && !urlError && (
        <Alert
          type="error"
          showIcon
          message="Не удалось загрузить данные аналитики"
          description={
            <Space direction="vertical">
              <span>{result.error.message}</span>
              {data && <span>Показаны ранее загруженные данные.</span>}
              <Button onClick={() => void result.refetch()}>Повторить</Button>
            </Space>
          }
        />
      )}
      {!urlError && (result.isPending || result.isPlaceholderData) && (
        <Card aria-label="Загрузка данных аналитики">
          <Skeleton active paragraph={{ rows: 5 }} />
        </Card>
      )}
      {!urlError && data && !result.isPlaceholderData && (
        <>
          {view === 'composition' ? (
            <AnalyticsComposition
              key={query}
              data={data as CompanyComposition}
              filters={filters}
              openDetails={setDetail}
            />
          ) : view === 'payments' ? (
            <AnalyticsPayments
              key={query}
              data={data as CompanyPayments}
              filters={filters}
              openDetails={setDetail}
            />
          ) : view === 'team' ? (
            <AnalyticsTeam
              key={query}
              data={data as CompanyTeam}
              filters={filters}
              openDetails={setDetail}
            />
          ) : (
            <AnalyticsOverview
              data={data as CompanyOverview}
              openDetails={setDetail}
            />
          )}
          <Collapse
            className="analytics-coverage-collapse"
            items={[
              {
                key: 'coverage',
                label: 'Полнота данных',
                children: <Coverage data={data} />,
              },
            ]}
          />
        </>
      )}
      {detail && (
        <AnalyticsDetails
          key={`${query}:${JSON.stringify(detail)}`}
          selection={detail}
          filters={filters}
          onClose={() => setDetail(null)}
        />
      )}
      <Collapse
        className="analytics-methodology"
        items={[
          {
            key: 'methodology',
            label: 'Как считаем и какие данные доступны',
            children: (
              <div className="analytics-methodology-grid">
                <div>
                  <Typography.Title level={3}>
                    Разные даты для разных вопросов
                  </Typography.Title>
                  <p>
                    Сумма заказов — текущая сумма всех договоров по дате
                    оформления заказа. Поступления и возвраты — по дате платежа,
                    в московском времени. Остатки и просрочка — на сегодня, по
                    всем датам заказов.
                  </p>
                </div>
                <div>
                  <Typography.Title level={3}>
                    Создатель — источник привязки
                  </Typography.Title>
                  <p>
                    Результаты сотрудников относятся к создателю заказа. Он не
                    является назначенным ответственным дизайнером. Архивные
                    салоны и группа «Без салона» сохраняются в итогах.
                  </p>
                </div>
                <div>
                  <Typography.Title level={3}>
                    Сравнение периодов
                  </Typography.Title>
                  <p>
                    По умолчанию — предыдущий период той же длины. При сравнении
                    с прошлым годом 29 февраля заменяется на 28 февраля.
                    Изменение заказов может менять прошлые итоги.
                  </p>
                </div>
                <div>
                  <Typography.Title level={3}>Границы анализа</Typography.Title>
                  <p>
                    CRM не хранит себестоимость, прибыль, обращения, категории
                    «кровать / шкаф» и фактическое завершение производства.
                    Записи платежей не подтверждают сверку с банком. Нулевую
                    цену нельзя автоматически считать отсутствующей.
                  </p>
                </div>
              </div>
            ),
          },
        ]}
      />
      <Typography.Paragraph className="analytics-note" type="secondary">
        Аналитика использует текущие записи CRM. Изменение заказов может менять
        показатели прошлых периодов.
      </Typography.Paragraph>
    </div>
  );
}
