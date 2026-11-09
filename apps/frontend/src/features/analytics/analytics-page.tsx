import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Drawer,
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
  CompanyOverview,
  CompanyTeam,
  CompanyPayments,
  CompanyComposition,
} from '../../api/types';
import { AnalyticsOverview } from './analytics-overview';
import { AnalyticsShowrooms, AnalyticsTeam } from './analytics-team';
import { AnalyticsPayments, AnalyticsPaymentTrend } from './analytics-payments';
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

const range = (period: { dateFrom: string; dateTo: string }) =>
  `${formatOrderDate(period.dateFrom)} — ${formatOrderDate(period.dateTo)}`;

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
    enabled: !urlError && (view === 'team' || view === 'overview'),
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
  const resolvedFilters =
    filters.allTime && data && !result.isPlaceholderData
      ? { ...filters, ...data.scope.period }
      : filters;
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
            { id: 'team', label: 'Сотрудники' },
            { id: 'payments', label: 'Рассрочки' },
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
              filters={resolvedFilters}
              openDetails={setDetail}
            />
          ) : view === 'payments' ? (
            <AnalyticsPayments
              key={query}
              data={data as CompanyPayments}
              filters={resolvedFilters}
              openDetails={setDetail}
            />
          ) : view === 'team' ? (
            <AnalyticsTeam
              key={query}
              data={data as CompanyTeam}
              filters={resolvedFilters}
              openDetails={setDetail}
            />
          ) : (
            <AnalyticsOverview
              showrooms={
                <section
                  className="analytics-showrooms"
                  aria-label="Показатели салонов"
                >
                  {teamResult.isError ? (
                    <Alert
                      type="error"
                      showIcon
                      message="Не удалось загрузить показатели салонов"
                      description={
                        <Button onClick={() => void teamResult.refetch()}>
                          Повторить загрузку салонов
                        </Button>
                      }
                    />
                  ) : teamResult.isPending || teamResult.isPlaceholderData ? (
                    <Card aria-label="Загрузка показателей салонов">
                      <Skeleton active paragraph={{ rows: 5 }} />
                    </Card>
                  ) : (
                    <AnalyticsShowrooms
                      key={query}
                      data={teamResult.data}
                      filters={
                        filters.allTime
                          ? { ...filters, ...teamResult.data.scope.period }
                          : filters
                      }
                      openDetails={setDetail}
                    />
                  )}
                </section>
              }
              paymentTrend={
                <AnalyticsPaymentTrend key={query} filters={resolvedFilters} />
              }
              data={data as CompanyOverview}
              openDetails={setDetail}
            />
          )}
        </>
      )}
      {detail && (
        <AnalyticsDetails
          key={`${query}:${JSON.stringify(detail)}`}
          selection={detail}
          filters={resolvedFilters}
          onClose={() => setDetail(null)}
        />
      )}
      <Typography.Paragraph className="analytics-note" type="secondary">
        Подъём не включён в аналитическую сумму заказов и услуг. Аналитика
        использует текущие записи CRM. Изменение заказов может менять показатели
        прошлых периодов.
      </Typography.Paragraph>
    </div>
  );
}
