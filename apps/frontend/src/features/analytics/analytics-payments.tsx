import { Alert, Button, Drawer, Grid, Typography } from 'antd';
import { useState } from 'react';
import type { CompanyPayments } from '../../api/types';
import { formatOrderDate } from '../orders/order-date';
import type { AnalyticsFilters } from './analytics-filters';
import type { AnalyticsDetailSelection } from './analytics-details';
import {
  AnalyticsContractHistory,
  PaymentRecords,
  PAYMENT_TITLES,
} from './analytics-payment-records';
import type { PaymentSelection, PaymentRow } from './analytics-payment-records';
import { analyticsCount, analyticsMoney } from './analytics-values';

function PaymentDrawer({
  selection,
  filters,
  onClose,
}: {
  selection: PaymentSelection;
  filters: AnalyticsFilters;
  onClose: () => void;
}) {
  const [history, setHistory] = useState<PaymentRow | null>(null);
  const mobile = Grid.useBreakpoint().md === false;
  return (
    <>
      <Drawer
        className="analytics-payment-drawer"
        title={PAYMENT_TITLES[selection.view]}
        open
        onClose={onClose}
        width={mobile ? '100%' : 1160}
        closable={{ 'aria-label': 'Закрыть список платежей' }}
      >
        <PaymentRecords
          key={JSON.stringify(selection)}
          filters={filters}
          selection={selection}
          onHistory={setHistory}
        />
      </Drawer>
      {history && (
        <AnalyticsContractHistory
          row={history}
          onClose={() => setHistory(null)}
        />
      )}
    </>
  );
}

export function AnalyticsPayments({
  data,
  filters,
  openDetails,
}: {
  data: CompanyPayments;
  filters: AnalyticsFilters;
  openDetails: (selection: AnalyticsDetailSelection) => void;
}) {
  const [selection, setSelection] = useState<PaymentSelection | null>(null);
  const exposure = [
    {
      view: 'balance' as const,
      label: 'Остаток к оплате',
      amount: data.exposure.balanceAmount,
      count: data.exposure.balanceOrderCount,
    },
    {
      view: 'overdue' as const,
      label: 'Просроченные рассрочки',
      amount: data.exposure.overdueAmount,
      count: data.exposure.overdueOrderCount,
    },
    {
      view: 'currentMonth' as const,
      label: 'Остаток к оплате на текущий месяц',
      amount: data.exposure.currentMonthAmount,
      count: data.exposure.currentMonthOrderCount,
    },
  ];
  return (
    <div className="analytics-payments">
      <section
        className="analytics-payment-current"
        aria-label="Текущие остатки и рассрочки"
      >
        <div className="analytics-payment-section-heading">
          <Typography.Title level={2}>
            Текущие остатки и рассрочки
          </Typography.Title>
          <Typography.Text type="secondary">
            На {formatOrderDate(data.exposure.asOfDate)}
          </Typography.Text>
        </div>
        <Typography.Paragraph
          type="secondary"
          className="analytics-payment-scope"
        >
          Период выше не ограничивает эти суммы. Салоны и создатели учитываются
          по фильтрам.
        </Typography.Paragraph>
        <div className="analytics-payment-exposure">
          {exposure.map((item) => (
            <button
              key={item.view}
              className={`analytics-payment-metric${item.view === 'overdue' ? ' overdue' : ''}`}
              onClick={() => setSelection({ view: item.view })}
            >
              <span>{item.label}</span>
              <strong>{analyticsMoney(item.amount)}</strong>
              <small>Заказов: {analyticsCount(item.count)}</small>
            </button>
          ))}
        </div>
        {data.exposure.withoutSchedule > 0 && (
          <Alert
            type="warning"
            showIcon
            message={`Без графика: ${analyticsCount(data.exposure.withoutSchedule)} из ${analyticsCount(data.exposure.installmentPlanCount)} рассрочек`}
            description="Эти рассрочки не включены в просрочку и будущие платежи по датам."
            action={
              <Button
                onClick={() =>
                  openDetails({
                    title: 'Рассрочки без графика · все даты',
                    view: 'withoutSchedule',
                  })
                }
              >
                Посмотреть заказы
              </Button>
            }
          />
        )}
        {data.exposure.overpaidContractCount > 0 && (
          <Typography.Paragraph type="secondary">
            Договоров с переплатой:{' '}
            {analyticsCount(data.exposure.overpaidContractCount)}. Переплаты не
            уменьшают остатки других договоров.
          </Typography.Paragraph>
        )}
      </section>
      {selection && (
        <PaymentDrawer
          selection={selection}
          filters={filters}
          onClose={() => setSelection(null)}
        />
      )}
    </div>
  );
}
