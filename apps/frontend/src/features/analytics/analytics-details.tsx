import { AnalyticsExportButton } from './analytics-export';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Grid,
  List,
  Skeleton,
  Space,
  Table,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type { CompanyDetails } from '../../api/types';
import { russianPaginationItemRender } from '../../components/table-pagination';
import { analyticsSearchParams } from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';
import {
  analyticsCount,
  analyticsMoney,
  analyticsRange,
} from './analytics-values';
import { formatOrderDate } from '../orders/order-date';

export type AnalyticsDetailSelection = {
  title: string;
  view: CompanyDetails['view'];
  dateFrom?: string;
  dateTo?: string;
  showroomId?: string;
  creatorId?: string;
  customerId?: string;
  serviceKind?: 'delivery' | 'assembly' | 'lifting' | 'other';
  mattressSeries?: string;
  mattressDetails?: 'unknown';
  kind?: 'furniture' | 'mattress' | 'services';
};
export function analyticsOrderLink(number: string) {
  return `/orders?${new URLSearchParams({ 'filters[0][field]': 'number', 'filters[0][operator]': 'contains', 'filters[0][value]': number })}`;
}
export function AnalyticsDetails({
  selection,
  filters,
  onClose,
}: {
  selection: AnalyticsDetailSelection;
  filters: AnalyticsFilters;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const screens = Grid.useBreakpoint();
  const params = analyticsSearchParams({
    ...filters,
    dateFrom: selection.dateFrom ?? filters.dateFrom,
    dateTo: selection.dateTo ?? filters.dateTo,
    creatorIds: selection.creatorId
      ? [selection.creatorId]
      : filters.creatorIds,
    showroomIds: selection.showroomId
      ? [selection.showroomId]
      : filters.showroomIds,
  });
  params.set('view', selection.view);
  params.set('page', String(page));
  params.set('pageSize', '25');
  if (selection.kind) params.set('kind', selection.kind);
  if (selection.customerId) params.set('customerId', selection.customerId);
  if (selection.serviceKind) params.set('serviceKind', selection.serviceKind);
  if (selection.mattressSeries)
    params.set('mattressSeries', selection.mattressSeries);
  if (selection.mattressDetails)
    params.set('mattressDetails', selection.mattressDetails);
  const query = params.toString();
  const result = useQuery<CompanyDetails>({
    queryKey: queryKeys.companyAnalyticsDetails(query),
    queryFn: () => api(`/statistics/company/details?${query}`),
    retry: false,
  });
  const data = result.data;
  const pagination = {
    current: page,
    pageSize: 25,
    total: data?.total ?? 0,
    onChange: setPage,
    showSizeChanger: false,
    itemRender: russianPaginationItemRender,
    showTotal: (total: number) => `Всего: ${analyticsCount(total)}`,
  };
  const dateTitle = ['overdue', 'upcoming'].includes(selection.view)
    ? 'Срок платежа'
    : selection.view === 'balance'
      ? 'Дата договора'
      : selection.view === 'payments'
        ? 'Дата платежа'
        : 'Дата заказа';
  return (
    <Drawer
      title={selection.title}
      open
      onClose={onClose}
      width={screens.md === false ? '100%' : 960}
      closable={{ 'aria-label': 'Закрыть подробности' }}
      closeIcon={<span aria-hidden="true">×</span>}
      className="analytics-detail-drawer"
    >
      <div className="analytics-export-toolbar">
        <AnalyticsExportButton
          label="Экспорт списка заказов CSV"
          path={`/statistics/company/details.csv?${query}`}
          disabled={!data || result.isError || data.total === 0}
        />
      </div>
      <Typography.Paragraph type="secondary">
        {data?.basis === 'current'
          ? `На сегодня, ${formatOrderDate(data.asOfDate)}. По всем датам заказов.`
          : selection.view === 'payments'
            ? 'По дате платежа, включая заказы прошлых периодов.'
            : `По дате заказа: ${analyticsRange(selection.dateFrom ?? filters.dateFrom, selection.dateTo ?? filters.dateTo)}.`}{' '}
        С учётом выбранных салонов и создателей.
        {selection.serviceKind
          ? ' Суммы только за выбранную услугу.'
          : selection.kind && ' Суммы только по выбранному виду договора.'}
      </Typography.Paragraph>
      {result.isPending ? (
        <Skeleton active />
      ) : result.isError ? (
        <Alert
          type="error"
          message="Не удалось загрузить подробности"
          description={
            <Space direction="vertical">
              <span>{result.error.message}</span>
              <Button onClick={() => void result.refetch()}>Повторить</Button>
            </Space>
          }
        />
      ) : (
        data && (
          <>
            <div className="analytics-detail-total">
              <span>Записей: {analyticsCount(data.total)}</span>
              <strong>Итого: {analyticsMoney(data.totalAmount)}</strong>
            </div>
            {screens.md === false ? (
              <List
                dataSource={data.data}
                locale={{
                  emptyText: <Empty description="Нет подходящих записей" />,
                }}
                pagination={pagination}
                renderItem={(row) => (
                  <List.Item>
                    <div className="analytics-detail-record">
                      <Link to={analyticsOrderLink(row.number)}>
                        {row.number}
                      </Link>
                      <strong>{analyticsMoney(row.amount)}</strong>
                      <span>
                        {dateTitle}: {formatOrderDate(row.date)}
                      </span>
                      <span>
                        {row.showroomName ?? 'Без салона'} · {row.creatorName}
                      </span>
                      {row.direction && (
                        <span>
                          {row.direction === 'refund'
                            ? 'Возврат платежа'
                            : 'Поступление'}
                        </span>
                      )}
                    </div>
                  </List.Item>
                )}
              />
            ) : (
              <Table
                rowKey="id"
                size="small"
                dataSource={data.data}
                pagination={pagination}
                scroll={{ x: 720 }}
                columns={[
                  {
                    title: 'Договор / заказ',
                    dataIndex: 'number',
                    render: (value: string) => (
                      <Link to={analyticsOrderLink(value)}>{value}</Link>
                    ),
                  },
                  {
                    title: dateTitle,
                    dataIndex: 'date',
                    render: formatOrderDate,
                  },
                  {
                    title: 'Салон',
                    dataIndex: 'showroomName',
                    render: (value: string | null) => value ?? 'Без салона',
                  },
                  { title: 'Создатель', dataIndex: 'creatorName' },
                  ...(selection.view === 'payments'
                    ? [
                        {
                          title: 'Операция',
                          dataIndex: 'direction',
                          render: (direction: string) =>
                            direction === 'refund' ? 'Возврат' : 'Поступление',
                        },
                      ]
                    : []),
                  {
                    title:
                      selection.view === 'balance' ||
                      selection.view === 'overdue' ||
                      selection.view === 'upcoming'
                        ? 'Остаток'
                        : 'Сумма',
                    dataIndex: 'amount',
                    align: 'right' as const,
                    render: analyticsMoney,
                  },
                ]}
              />
            )}
            <Typography.Paragraph type="secondary" className="analytics-note">
              Ссылки открывают поиск договора в разделе заказов. Изменения
              записей могут менять итоги.
            </Typography.Paragraph>
          </>
        )
      )}
    </Drawer>
  );
}
