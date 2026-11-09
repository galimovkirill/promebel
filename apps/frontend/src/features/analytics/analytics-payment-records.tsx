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
  Table,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type {
  CompanyPaymentDetails,
  ContractPaymentList,
} from '../../api/types';
import { russianPaginationItemRender } from '../../components/table-pagination';
import { formatOrderDate } from '../orders/order-date';
import { analyticsOrderLink } from './analytics-details';
import { analyticsSearchParams } from './analytics-filters';
import type { AnalyticsFilters } from './analytics-filters';
import {
  analyticsCount,
  analyticsMoney,
  analyticsRange,
} from './analytics-values';

export type PaymentSelection = {
  view: CompanyPaymentDetails['view'];
  bucket?: '1-7' | '8-30' | '31-60' | '61+';
  dueDate?: string;
  dateFrom?: string;
  dateTo?: string;
};
export type PaymentRow = CompanyPaymentDetails['data'][number];
export const PAYMENT_TITLES = {
  ledger: 'Платежи за период',
  balance: 'Остатки к оплате',
  overdue: 'Просроченные рассрочки',
  currentMonth: 'Остаток к оплате на текущий месяц',
};

export function PaymentRecords({
  filters,
  selection,
  onHistory,
}: {
  filters: AnalyticsFilters;
  selection: PaymentSelection;
  onHistory: (row: PaymentRow) => void;
}) {
  const [page, setPage] = useState(1);
  const mobile = Grid.useBreakpoint().md === false;
  const params = analyticsSearchParams({
    ...filters,
    allTime: selection.dateFrom || selection.dateTo ? false : filters.allTime,
    dateFrom: selection.dateFrom ?? filters.dateFrom,
    dateTo: selection.dateTo ?? filters.dateTo,
  });
  params.set('view', selection.view);
  params.set('page', String(page));
  const pageSize = mobile ? 10 : 25;
  params.set('pageSize', String(pageSize));
  if (selection.bucket) params.set('bucket', selection.bucket);
  if (selection.dueDate) params.set('dueDate', selection.dueDate);
  const query = params.toString();
  const result = useQuery<CompanyPaymentDetails>({
    queryKey: queryKeys.companyAnalyticsPaymentDetails(query),
    queryFn: () => api(`/statistics/company/payment-details?${query}`),
    retry: false,
  });
  const data = result.data;
  const schedule = ['overdue', 'currentMonth'].includes(selection.view);
  const pagination = {
    current: page,
    pageSize,
    total: data?.total ?? 0,
    onChange: setPage,
    showSizeChanger: false,
    itemRender: russianPaginationItemRender,
    showTotal: (n: number) => `Записей: ${analyticsCount(n)}`,
  };
  const history = (row: PaymentRow) => (
    <Button
      type="link"
      aria-label={`История платежей по договору ${row.number}`}
      onClick={() => onHistory(row)}
    >
      Платежи
    </Button>
  );
  return (
    <div className="analytics-payment-records">
      <div className="analytics-payment-record-heading">
        <Typography.Paragraph type="secondary">
          {selection.view === 'ledger'
            ? `По дате платежа: ${analyticsRange(selection.dateFrom ?? filters.dateFrom, selection.dateTo ?? filters.dateTo)}.`
            : `На сегодня${data ? `, ${formatOrderDate(data.asOfDate)}` : ''} · по всем датам заказов.`}
          {selection.view === 'currentMonth' &&
            data?.currentMonthPeriod &&
            ` Сроки текущего месяца: ${analyticsRange(data.currentMonthPeriod.dateFrom, data.currentMonthPeriod.dateTo)}. Фильтр периода не применяется.`}
          {selection.bucket &&
            ` Просрочка: ${selection.bucket === '61+' ? '61 день и более' : `${selection.bucket} дней`}.`}
          {selection.dueDate && ` Срок: ${formatOrderDate(selection.dueDate)}.`}
        </Typography.Paragraph>
        <div className="analytics-record-actions">
          <AnalyticsExportButton
            label="Экспорт списка платежей CSV"
            path={`/statistics/company/payment-details.csv?${query}`}
            disabled={!data || result.isError || data.total === 0}
          />
        </div>
      </div>
      {result.isPending ? (
        <Skeleton active />
      ) : result.isError ? (
        <Alert
          type="error"
          message="Не удалось загрузить список платежей"
          description={result.error.message}
          action={
            <Button onClick={() => void result.refetch()}>Повторить</Button>
          }
        />
      ) : (
        data && (
          <>
            <div className="analytics-detail-total">
              <span>Записей: {analyticsCount(data.total)}</span>
              <strong>Итого: {analyticsMoney(data.totalAmount)}</strong>
            </div>
            {mobile ? (
              <List
                dataSource={data.data}
                pagination={pagination}
                locale={{
                  emptyText: <Empty description="Нет подходящих платежей" />,
                }}
                renderItem={(row) => (
                  <List.Item>
                    <div className="analytics-payment-record">
                      <Link to={analyticsOrderLink(row.number)}>
                        {row.number}
                      </Link>
                      <strong>{analyticsMoney(row.amount)}</strong>
                      <span>
                        {selection.view === 'ledger'
                          ? 'Дата платежа'
                          : schedule
                            ? 'Срок платежа'
                            : 'Дата договора'}
                        : {formatOrderDate(row.date)}
                      </span>
                      <span>
                        {row.customerName ?? 'Клиент не указан'} ·{' '}
                        {row.showroomName ?? 'Без салона'}
                      </span>
                      {row.purpose && <span>{row.purpose}</span>}
                      {schedule && (
                        <>
                          <span>
                            По графику:{' '}
                            {analyticsMoney(row.scheduledAmount ?? '0')} ·
                            оплачено: {analyticsMoney(row.paidAmount ?? '0')}
                          </span>
                          <span>
                            Просрочка: {analyticsCount(row.daysOverdue ?? 0)}{' '}
                            дн.
                          </span>
                        </>
                      )}
                      {history(row)}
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
                scroll={{ x: schedule ? 1200 : 950 }}
                locale={{
                  emptyText: <Empty description="Нет подходящих платежей" />,
                }}
                columns={[
                  {
                    title: 'Договор',
                    dataIndex: 'number',
                    render: (value: string) => (
                      <Link to={analyticsOrderLink(value)}>{value}</Link>
                    ),
                  },
                  {
                    title:
                      selection.view === 'ledger'
                        ? 'Дата платежа'
                        : schedule
                          ? 'Срок платежа'
                          : 'Дата договора',
                    dataIndex: 'date',
                    render: formatOrderDate,
                  },
                  {
                    title: 'Клиент',
                    dataIndex: 'customerName',
                    render: (v: string | null) => v ?? 'Не указан',
                  },
                  {
                    title: 'Салон',
                    dataIndex: 'showroomName',
                    render: (v: string | null) => v ?? 'Без салона',
                  },
                  ...(schedule
                    ? [
                        { title: 'Дней просрочки', dataIndex: 'daysOverdue' },
                        {
                          title: 'По графику',
                          dataIndex: 'scheduledAmount',
                          render: (v: string) => analyticsMoney(v),
                        },
                        {
                          title: 'Оплачено',
                          dataIndex: 'paidAmount',
                          render: (v: string) => analyticsMoney(v),
                        },
                      ]
                    : []),
                  {
                    title: selection.view === 'ledger' ? 'Сумма' : 'Остаток',
                    dataIndex: 'amount',
                    align: 'right',
                    fixed: 'right',
                    width: 160,
                    render: (value: string) => (
                      <strong>{analyticsMoney(value)}</strong>
                    ),
                  },
                  {
                    title: 'История',
                    key: 'history',
                    fixed: 'right',
                    width: 90,
                    render: (_: unknown, row: PaymentRow) => history(row),
                  },
                ]}
              />
            )}
          </>
        )
      )}
    </div>
  );
}

export function AnalyticsContractHistory({
  row,
  onClose,
}: {
  row: PaymentRow;
  onClose: () => void;
}) {
  const mobile = Grid.useBreakpoint().md === false;
  const result = useQuery<ContractPaymentList>({
    queryKey: queryKeys.contractPayments(row.contractId),
    queryFn: () => api(`/contracts/${row.contractId}/payments`),
    retry: false,
  });
  return (
    <Drawer
      title={`История платежей · ${row.number}`}
      open
      onClose={onClose}
      width={mobile ? '100%' : 720}
      closable={{ 'aria-label': 'Закрыть историю платежей' }}
      className="analytics-history-drawer"
    >
      <Typography.Paragraph type="secondary">
        Полная история договора, вне периода аналитики.
      </Typography.Paragraph>
      {result.isPending ? (
        <Skeleton active />
      ) : result.isError ? (
        <Alert
          type="error"
          message="Не удалось загрузить историю платежей"
          description={result.error.message}
          action={
            <Button onClick={() => void result.refetch()}>Повторить</Button>
          }
        />
      ) : (
        result.data && (
          <>
            <div className="analytics-detail-total">
              <span>Оплачено</span>
              <strong>{analyticsMoney(result.data.paidAmount)}</strong>
            </div>
            <List
              dataSource={result.data.data}
              rowKey="id"
              locale={{
                emptyText: <Empty description="Платежей по договору нет" />,
              }}
              renderItem={(payment) => (
                <List.Item>
                  <div className="analytics-payment-history-row">
                    <div>
                      <strong>Поступление</strong>
                      <span>
                        {new Intl.DateTimeFormat('ru-RU', {
                          timeZone: 'Europe/Moscow',
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }).format(new Date(payment.receivedAt))}{' '}
                        МСК
                      </span>
                      <span>
                        {[payment.purpose, payment.method]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      <span>{payment.recordedBy.name}</span>
                      {payment.installmentDueDate && (
                        <span>
                          Срок по графику:{' '}
                          {formatOrderDate(payment.installmentDueDate)}
                        </span>
                      )}
                    </div>
                    <strong>{analyticsMoney(payment.amount)}</strong>
                  </div>
                </List.Item>
              )}
            />
            <Link to={analyticsOrderLink(row.number)}>
              Открыть договор в заказах
            </Link>
          </>
        )
      )}
    </Drawer>
  );
}
