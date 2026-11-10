import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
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
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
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
  shortCreatorName,
} from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';

const range = (period: { dateFrom: string; dateTo: string }) =>
  `${formatOrderDate(period.dateFrom)} — ${formatOrderDate(period.dateTo)}`;

function AnalyticsSection({
  id,
  label,
  loadingLabel,
  errorMessage,
  result,
  children,
}: {
  id?: string;
  label: string;
  loadingLabel: string;
  errorMessage: string;
  result: Pick<
    UseQueryResult,
    'data' | 'isError' | 'error' | 'isPending' | 'isPlaceholderData' | 'refetch'
  >;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      className="analytics-section"
      aria-label={label}
    >
      {result.isError && (
        <Alert
          type="error"
          showIcon
          message={errorMessage}
          description={
            <Space direction="vertical">
              <span>{result.error?.message}</span>
              {Boolean(result.data) && (
                <span>Показаны ранее загруженные данные.</span>
              )}
              <Button onClick={() => void result.refetch()}>Повторить</Button>
            </Space>
          }
        />
      )}
      {(result.isPending || result.isPlaceholderData) && (
        <Card aria-label={loadingLabel}>
          <Skeleton active paragraph={{ rows: 5 }} />
        </Card>
      )}
      {Boolean(result.data) && !result.isPlaceholderData && children}
    </section>
  );
}

export function AnalyticsPage() {
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.has('view')) {
      const next = new URLSearchParams(params);
      next.delete('view');
      setParams(next, { replace: true });
    }
  }, [params, setParams]);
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
    enabled: !urlError,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const teamResult = useQuery<CompanyTeam>({
    queryKey: queryKeys.companyAnalyticsTeam(query),
    queryFn: () => api(`/statistics/company/team?${query}`),
    enabled: !urlError,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const paymentsResult = useQuery<CompanyPayments>({
    queryKey: queryKeys.companyAnalyticsPayments(query),
    queryFn: () => api(`/statistics/company/payments?${query}`),
    enabled: !urlError,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const compositionResult = useQuery<CompanyComposition>({
    queryKey: queryKeys.companyAnalyticsComposition(query),
    queryFn: () => api(`/statistics/company/composition?${query}`),
    enabled: !urlError,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const context = [
    overviewResult,
    teamResult,
    paymentsResult,
    compositionResult,
  ].find((result) => result.data && !result.isPlaceholderData)?.data;
  const resolveFilters = (data: { scope: CompanyOverview['scope'] }) =>
    filters.allTime ? { ...filters, ...data.scope.period } : filters;
  const resolvedFilters = context ? resolveFilters(context) : filters;
  const apply = (next: AnalyticsFilters) => {
    setDetail(null);
    const nextParams = analyticsSearchParams(next);
    setParams(nextParams);
    setFiltersOpen(false);
  };
  const reset = () => apply(defaultAnalyticsFilters());
  const filterForm = (
    <AnalyticsFilterForm
      key={params.toString()}
      initial={filters}
      options={context?.options}
      onApply={apply}
      onReset={reset}
    />
  );
  const selectedCount = filters.showroomIds.length + filters.creatorIds.length;
  const appliedPeriod = filters.allTime ? 'За всё время' : range(filters);
  const summarize = (labels: string[], empty: string) =>
    labels.length
      ? `${labels.slice(0, 2).join(', ')}${labels.length > 2 ? ` · ещё ${labels.length - 2}` : ''}`
      : empty;
  const showroomNames = filters.showroomIds.map(
    (id) =>
      context?.options.showrooms.find((s) => s.id === id)?.name ??
      'Выбранный салон',
  );
  const creatorNames = filters.creatorIds.map((id) => {
    const creator = context?.options.creators.find((c) => c.id === id);
    return creator ? shortCreatorName(creator.name) : 'Выбранный сотрудник';
  });
  const openFilters = () => {
    if (mobile) setFiltersOpen(true);
    else {
      document
        .getElementById('analytics-filters')
        ?.scrollIntoView({ block: 'start' });
      document
        .querySelector<HTMLElement>('#analytics-filters input')
        ?.focus({ preventScroll: true });
    }
  };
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
      <section
        id="analytics-filters"
        className="analytics-filters"
        aria-label="Фильтры аналитики"
      >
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
      {!urlError && (
        <div
          className="analytics-filter-summary"
          role="region"
          aria-label="Применённые фильтры"
        >
          <strong>Период: {appliedPeriod}</strong>
          <span>Салоны: {summarize(showroomNames, 'все')}</span>
          <span>Создатели: {summarize(creatorNames, 'все')}</span>
        </div>
      )}
      <section className="analytics-scope" aria-label="Период сравнения">
        {!urlError && context && (
          <Typography.Text type="secondary">
            {context.scope.comparisonPeriod
              ? `Сравнение: ${range(context.scope.comparisonPeriod)}`
              : 'Без сравнения'}
          </Typography.Text>
        )}
      </section>
      {!urlError && (
        <nav
          className="analytics-section-nav"
          aria-label="Навигация по аналитике"
        >
          <div className="analytics-section-links">
            {[
              ['overview', 'Показатели'],
              ['showrooms', 'Салоны'],
              ['team', 'Сотрудники'],
              ['payments', 'Рассрочки'],
              ['composition', 'Клиенты'],
            ].map(([id, label]) => (
              <a
                key={id}
                href={`#analytics-${id === 'team' && (!teamResult.data || teamResult.isPlaceholderData) ? 'showrooms' : id}`}
                onClick={() => {
                  document
                    .getElementById(`analytics-${id}`)
                    ?.focus({ preventScroll: true });
                }}
              >
                {label}
              </a>
            ))}
          </div>
          <div className="analytics-section-tools">
            <span>{appliedPeriod}</span>
            <Button onClick={openFilters}>Изменить фильтры</Button>
          </div>
        </nav>
      )}
      {!urlError && (
        <div className="analytics-sections">
          <AnalyticsSection
            id="analytics-overview"
            label="Обзор"
            loadingLabel="Загрузка данных аналитики"
            errorMessage="Не удалось загрузить данные аналитики"
            result={overviewResult}
          >
            {overviewResult.data && (
              <AnalyticsOverview
                data={overviewResult.data}
                openDetails={setDetail}
              />
            )}
          </AnalyticsSection>
          <AnalyticsSection
            id="analytics-showrooms"
            label="Салоны и сотрудники"
            loadingLabel="Загрузка показателей салонов"
            errorMessage="Не удалось загрузить показатели салонов и сотрудников"
            result={teamResult}
          >
            {teamResult.data && (
              <>
                <section
                  className="analytics-showrooms"
                  aria-label="Показатели салонов"
                >
                  <AnalyticsShowrooms
                    key={query}
                    data={teamResult.data}
                    filters={resolveFilters(teamResult.data)}
                    openDetails={setDetail}
                  />
                </section>
                <AnalyticsTeam
                  key={query}
                  data={teamResult.data}
                  filters={resolveFilters(teamResult.data)}
                  openDetails={setDetail}
                />
              </>
            )}
          </AnalyticsSection>
          <AnalyticsSection
            id="analytics-payments"
            label="Рассрочки"
            loadingLabel="Загрузка данных рассрочек"
            errorMessage="Не удалось загрузить данные рассрочек"
            result={paymentsResult}
          >
            {paymentsResult.data && (
              <AnalyticsPayments
                key={query}
                data={paymentsResult.data}
                filters={resolveFilters(paymentsResult.data)}
                openDetails={setDetail}
              />
            )}
          </AnalyticsSection>
          <AnalyticsSection
            id="analytics-composition"
            label="Клиенты и состав"
            loadingLabel="Загрузка данных клиентов и состава"
            errorMessage="Не удалось загрузить данные клиентов и состава"
            result={compositionResult}
          >
            {compositionResult.data && (
              <AnalyticsComposition
                key={query}
                data={compositionResult.data}
                filters={resolveFilters(compositionResult.data)}
                openDetails={setDetail}
              />
            )}
          </AnalyticsSection>
        </div>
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
