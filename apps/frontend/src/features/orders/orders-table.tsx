import {
  Alert,
  Button,
  Descriptions,
  List,
  Modal,
  Space,
  Table,
  Tooltip,
  Typography,
} from 'antd';
import { memo, useState } from 'react';
import { ELEVATOR_LABELS, type Contract, type Order } from '../../api/types';
import { ActionIcon } from '../../components/action-icon';
import { formatPhoneNumber } from '../../components/phone-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';
import { customerName } from '../customers/customer-display';
import { formatOrderDate } from './order-date';
import { formatKopecks, moneyToKopecks, rubleFormatter } from './money';
import { OrderAttachmentsModal } from './order-attachments-modal';

function contractLabel(contract: Contract, order: Order) {
  if (contract.kind === 'mattress') return 'Договор на матрас';
  if (contract.kind === 'services') {
    return order.customer?.type === 'legalEntity'
      ? 'Договор на услуги для юр.лица'
      : 'Договор на услуги';
  }
  if (order.customer?.type === 'legalEntity') {
    return 'Договор на изделие для юр.лица';
  }
  return contract.paymentScheme === 'installment'
    ? 'Договор на изделие в рассрочку'
    : 'Договор (на изделие)';
}

function documentContractsForOrder(order: Order) {
  return order.contracts;
}

function mandatoryContractForOrder(order: Order) {
  return (
    order.contracts.find((contract) => contract.kind === 'furniture') ??
    order.contracts.find((contract) => contract.kind === 'services') ??
    order.contracts[0]
  );
}

function shortEmployeeName(name: string) {
  const [lastName, ...otherNames] = name.trim().split(/\s+/);
  const initials = otherNames
    .map((part) => `${part.slice(0, 1).toLocaleUpperCase(UI_LOCALE)}.`)
    .join(' ');

  return [lastName, initials].filter(Boolean).join(' ');
}

function money(value: string) {
  return rubleFormatter.format(Number(value));
}

function remainingAmount(order: Order) {
  const total = moneyToKopecks(order.totalCost);
  const paid = moneyToKopecks(order.paidAmount);
  return total === null || paid === null
    ? order.balance
    : formatKopecks(total - paid);
}

const installmentStatusLabels = {
  upcoming: 'Ожидается',
  partial: 'Частично оплачен',
  due_today: 'Срок сегодня',
  overdue: 'Просрочен',
  paid: 'Оплачен',
} as const;

function OrderDetails({
  order,
  canGenerateSchedule,
  onGenerateSchedule,
}: {
  order: Order;
  canGenerateSchedule: boolean;
  onGenerateSchedule: (order: Order) => void;
}) {
  const customer = order.customer;
  const installmentPlan = order.contracts.find(
    (contract) => contract.kind === 'furniture',
  )?.installmentPlan;

  return (
    <div
      className="order-details"
      aria-label={`Подробная информация о заказе ${order.number}`}
    >
      <section aria-labelledby={`order-${order.id}-contract`}>
        <Typography.Title level={5} id={`order-${order.id}-contract`}>
          Договор
        </Typography.Title>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label="Покупатель">
            {customer ? customerName(customer) : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Электронная почта">
            {customer?.email ?? 'Не указана'}
          </Descriptions.Item>
          <Descriptions.Item label="Дата">
            {formatOrderDate(order.orderDate)}
          </Descriptions.Item>
          <Descriptions.Item label="Тип покупателя">
            {customer
              ? customer.type === 'legalEntity'
                ? 'Юр.лицо'
                : 'Физ.лицо'
              : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Салон">
            {order.showroom
              ? `${order.showroom.name} (${order.showroom.code})`
              : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Срок изготовления">
            {order.hasFurniture
              ? `${new Intl.NumberFormat(UI_LOCALE).format(order.productionDays)} раб. дн.`
              : 'Не применяется'}
          </Descriptions.Item>
          <Descriptions.Item label="Тип изделия">
            {order.productType === 'cabinetFurniture'
              ? 'Корпусная мебель'
              : order.productType === 'bed'
                ? 'Кровать'
                : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Комментарий" span="filled">
            <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {order.comment || 'Не указан'}
            </span>
          </Descriptions.Item>
        </Descriptions>
      </section>

      <section aria-labelledby={`order-${order.id}-delivery`}>
        <Typography.Title level={5} id={`order-${order.id}-delivery`}>
          Доставка
        </Typography.Title>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label="Адрес">
            {order.address ?? 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Этаж">
            {order.floor === null
              ? 'Не указан'
              : new Intl.NumberFormat(UI_LOCALE).format(order.floor)}
          </Descriptions.Item>
          <Descriptions.Item label="Лифт">
            {order.elevator ? ELEVATOR_LABELS[order.elevator] : 'Не указан'}
          </Descriptions.Item>
        </Descriptions>
      </section>

      <section aria-labelledby={`order-${order.id}-costs`}>
        <Typography.Title level={5} id={`order-${order.id}-costs`}>
          Стоимость и оплата
        </Typography.Title>
        <div className="order-cost-columns">
          <Descriptions className="order-cost-column" size="small" column={1}>
            <Descriptions.Item label="Стоимость изделия">
              {money(order.productCost)}
            </Descriptions.Item>
            <Descriptions.Item label="Доставка">
              {money(order.deliveryCost)}
            </Descriptions.Item>
            <Descriptions.Item label="Сборка">
              {money(order.assemblyCost)}
            </Descriptions.Item>
            <Descriptions.Item label="Общая стоимость">
              {money(order.totalCost)}
            </Descriptions.Item>
            <Descriptions.Item label="Подъём">
              {money(order.liftingCost)}
            </Descriptions.Item>
          </Descriptions>
          <Descriptions className="order-cost-column" size="small" column={1}>
            <Descriptions.Item label="Оплачено">
              {money(order.paidAmount)}
            </Descriptions.Item>
            <Descriptions.Item label="Предоплата по изделию">
              {money(order.prepayment)}
            </Descriptions.Item>
            <Descriptions.Item
              label={Number(order.balance) < 0 ? 'Переплата' : 'Остаток'}
            >
              {money(
                Number(order.balance) < 0
                  ? order.balance.slice(1)
                  : order.balance,
              )}
            </Descriptions.Item>
          </Descriptions>
        </div>
      </section>

      {order.hasInstallment && installmentPlan && (
        <section
          className="order-installment-schedule"
          aria-labelledby={`order-${order.id}-installments`}
        >
          <Typography.Title level={5} id={`order-${order.id}-installments`}>
            График платежей по рассрочке
          </Typography.Title>
          {installmentPlan.firstPaymentDate ? (
            <Table
              className="installment-schedule-table"
              rowKey="id"
              rowClassName={(record) =>
                `installment-schedule-row installment-schedule-row-${record.status}`
              }
              size="small"
              pagination={false}
              scroll={{ x: 820 }}
              dataSource={installmentPlan.schedule}
              columns={[
                { title: '№', dataIndex: 'sequence', width: 56 },
                {
                  title: 'Дата платежа',
                  dataIndex: 'dueDate',
                  render: (value: string) => formatOrderDate(value),
                },
                {
                  title: 'По графику',
                  dataIndex: 'amount',
                  align: 'right',
                  render: money,
                },
                {
                  title: 'Оплачено',
                  dataIndex: 'paidAmount',
                  align: 'right',
                  render: money,
                },
                {
                  title: 'Остаток',
                  dataIndex: 'balance',
                  align: 'right',
                  render: money,
                },
                {
                  title: 'Дата оплаты',
                  dataIndex: 'lastPaymentAt',
                  render: (value: string | null) =>
                    value
                      ? new Intl.DateTimeFormat(UI_LOCALE, {
                          dateStyle: 'medium',
                        }).format(new Date(value))
                      : '—',
                },
                {
                  title: 'Статус',
                  dataIndex: 'status',
                  render: (value: keyof typeof installmentStatusLabels) =>
                    installmentStatusLabels[value],
                },
              ]}
            />
          ) : (
            <Alert
              type="warning"
              message="График платежей не задан."
              action={
                canGenerateSchedule ? (
                  <Button onClick={() => onGenerateSchedule(order)}>
                    Сформировать график
                  </Button>
                ) : undefined
              }
            />
          )}
        </section>
      )}
    </div>
  );
}

type OrdersTableProps = {
  orders: Order[];
  total: number;
  currentPage: number;
  pageSize: number;
  loading: boolean;
  loadFailed: boolean;
  canCreate: boolean;
  canDelete: boolean;
  generatingContractId?: string;
  onPageChange: (page: number, pageSize: number) => void;
  onEdit: (order: Order) => void;
  onOpenPayments: (order: Order) => void;
  onDownloadContract: (contract: Contract) => void;
  onDownloadMandatoryContract: (contract: Contract) => void;
  onDelete: (order: Order) => void;
  onGenerateInstallmentSchedule: (order: Order) => void;
};

export const OrdersTable = memo(function OrdersTable({
  orders,
  total,
  currentPage,
  pageSize,
  loading,
  loadFailed,
  canCreate,
  canDelete,
  generatingContractId,
  onPageChange,
  onEdit,
  onOpenPayments,
  onDownloadContract,
  onDownloadMandatoryContract,
  onDelete,
  onGenerateInstallmentSchedule,
}: OrdersTableProps) {
  const [downloadOrderId, setDownloadOrderId] = useState<string>();
  const [attachmentOrderId, setAttachmentOrderId] = useState<string>();
  const downloadOrder = orders.find((order) => order.id === downloadOrderId);
  const attachmentOrder = orders.find(
    (order) => order.id === attachmentOrderId,
  );
  const downloadableContracts = downloadOrder
    ? documentContractsForOrder(downloadOrder).filter(
        (contract) =>
          canCreate || Boolean(contract.issuedAt && contract.latestDocument),
      )
    : [];
  const mandatoryBaseContract = downloadOrder
    ? mandatoryContractForOrder(downloadOrder)
    : undefined;
  const mandatoryContract =
    mandatoryBaseContract &&
    (canCreate ||
      Boolean(
        mandatoryBaseContract.mandatoryIssuedAt &&
        mandatoryBaseContract.latestMandatoryDocument,
      ))
      ? mandatoryBaseContract
      : undefined;
  const downloadableItems = [
    ...downloadableContracts.map((contract) => ({
      type: 'contract' as const,
      contract,
    })),
    ...(mandatoryContract
      ? [{ type: 'mandatory' as const, contract: mandatoryContract }]
      : []),
  ];

  return (
    <div className="table-card">
      <div className="table-caption">
        <Typography.Text strong>Все заказы</Typography.Text>
        <Typography.Text type="secondary">
          Заказов: {new Intl.NumberFormat(UI_LOCALE).format(total)}
        </Typography.Text>
      </div>
      <Table<Order>
        rowKey="id"
        dataSource={orders}
        loading={loading}
        scroll={{ x: 1110 }}
        locale={{
          emptyText: loadFailed
            ? 'Заказы недоступны'
            : canCreate
              ? 'Заказов пока нет. Создайте первый заказ.'
              : 'Заказов пока нет.',
        }}
        pagination={{
          current: currentPage,
          pageSize,
          total,
          onChange: onPageChange,
          showSizeChanger: { 'aria-label': 'Записей на странице' },
          pageSizeOptions: PAGE_SIZE_OPTIONS,
          itemRender: russianPaginationItemRender,
        }}
        expandable={{
          columnTitle: <span className="visually-hidden">Подробности</span>,
          columnWidth: 48,
          expandedRowRender: (order) => (
            <OrderDetails
              order={order}
              canGenerateSchedule={canCreate}
              onGenerateSchedule={onGenerateInstallmentSchedule}
            />
          ),
          expandIcon: ({ expanded, onExpand, record }) => (
            <Tooltip
              title={expanded ? 'Скрыть подробности' : 'Показать подробности'}
            >
              <Button
                type="text"
                size="small"
                className={`order-expand-button${expanded ? ' order-expand-button-open' : ''}`}
                aria-label={`${expanded ? 'Скрыть' : 'Показать'} подробности заказа ${record.number}`}
                aria-expanded={expanded}
                onClick={(event) => onExpand(record, event)}
              >
                <span aria-hidden="true">›</span>
              </Button>
            </Tooltip>
          ),
        }}
      >
        <Table.Column<Order>
          title="Номер договора"
          dataIndex="number"
          width={160}
          render={(value: string, order) => (
            <Typography.Text strong>
              {value}
              {order.hasInstallment ? '/Р' : ''}
            </Typography.Text>
          )}
        />
        <Table.Column<Order>
          title="Стоимость"
          dataIndex="totalCost"
          className="order-money-cell"
          align="right"
          width={132}
          render={(value: string, order) => (
            <Tooltip
              title={
                <div>
                  {order.contracts.map((contract) => (
                    <div key={contract.id}>
                      {contract.number}:{' '}
                      {rubleFormatter.format(Number(contract.totalAmount))}
                    </div>
                  ))}
                </div>
              }
            >
              <Typography.Text>
                {rubleFormatter.format(Number(value))}
              </Typography.Text>
            </Tooltip>
          )}
        />
        <Table.Column<Order>
          title="Оплачено"
          dataIndex="paidAmount"
          className="order-money-cell"
          align="right"
          width={132}
          render={(value: string) => (
            <Typography.Text>
              {rubleFormatter.format(Number(value))}
            </Typography.Text>
          )}
        />
        <Table.Column<Order>
          title="К оплате"
          key="balance"
          className="order-money-cell"
          align="right"
          width={132}
          render={(_, order) => (
            <Typography.Text strong>
              {Number(remainingAmount(order)) < 0
                ? `Переплата: ${money(remainingAmount(order).slice(1))}`
                : money(remainingAmount(order))}
            </Typography.Text>
          )}
        />
        <Table.Column<Order>
          title={
            <Tooltip title="Предполагаемая дата доставки">
              <span>Дата доставки</span>
            </Tooltip>
          }
          key="deliveryDateRange"
          width={220}
          render={(_, order) => (
            <span className="order-delivery-range">
              <span>{formatOrderDate(order.deliveryDateFrom)}</span>
              <span>
                {' — '}
                {formatOrderDate(order.deliveryDateTo)}
              </span>
            </span>
          )}
        />
        <Table.Column<Order>
          title="Дизайнер"
          dataIndex={['createdBy', 'name']}
          width={160}
          render={(value: string) => shortEmployeeName(value)}
        />
        <Table.Column<Order>
          title="Телефон клиента"
          dataIndex={['customer', 'phoneNumber']}
          width={170}
          render={(value: string | null | undefined) =>
            formatPhoneNumber(value) || '—'
          }
        />
        <Table.Column<Order>
          title="Действия"
          key="actions"
          width={176}
          fixed="right"
          render={(_, order) => {
            const documentContracts = documentContractsForOrder(order).filter(
              (contract) =>
                canCreate ||
                Boolean(contract.issuedAt && contract.latestDocument),
            );
            return (
              <Space size={4}>
                <Tooltip title="Редактировать заказ">
                  <Button
                    size="small"
                    icon={<ActionIcon action="edit" />}
                    aria-label={`Редактировать заказ ${order.contractNumber}`}
                    onClick={() => onEdit(order)}
                  />
                </Tooltip>
                <Tooltip title="Платежи по заказу">
                  <Button
                    size="small"
                    icon={<ActionIcon action="payments" />}
                    aria-label={`Открыть платежи заказа ${order.number}`}
                    onClick={() => onOpenPayments(order)}
                  />
                </Tooltip>
                <Tooltip title="Файлы заказа">
                  <Button
                    size="small"
                    icon={<ActionIcon action="attachments" />}
                    aria-label={`Открыть файлы заказа ${order.number}`}
                    onClick={() => setAttachmentOrderId(order.id)}
                  />
                </Tooltip>
                {documentContracts.length > 0 && (
                  <Tooltip title="Скачать договоры">
                    <Button
                      size="small"
                      icon={<ActionIcon action="download" />}
                      aria-label={`Открыть список договоров заказа ${order.number}`}
                      onClick={() => setDownloadOrderId(order.id)}
                    />
                  </Tooltip>
                )}
                {canDelete && (
                  <Tooltip title="Удалить заказ">
                    <Button
                      danger
                      size="small"
                      icon={<ActionIcon action="delete" />}
                      aria-label={`Удалить заказ ${order.contractNumber}`}
                      onClick={() => onDelete(order)}
                    />
                  </Tooltip>
                )}
              </Space>
            );
          }}
        />
      </Table>
      <Modal
        title={`Договоры заказа ${downloadOrder?.number ?? ''}`}
        open={Boolean(downloadOrder)}
        onCancel={() => setDownloadOrderId(undefined)}
        footer={null}
        width={560}
        closeIcon={<span aria-label="Закрыть">×</span>}
      >
        <List
          dataSource={downloadableItems}
          renderItem={(item) => (
            <List.Item
              actions={[
                <Button
                  key="download"
                  icon={<ActionIcon action="download" />}
                  aria-label={
                    item.type === 'mandatory'
                      ? `Скачать обязательный договор к договору ${item.contract.number}`
                      : `Скачать договор ${item.contract.number}`
                  }
                  loading={
                    generatingContractId ===
                    (item.type === 'mandatory'
                      ? `mandatory:${item.contract.id}`
                      : item.contract.id)
                  }
                  onClick={() =>
                    item.type === 'mandatory'
                      ? onDownloadMandatoryContract(item.contract)
                      : onDownloadContract(item.contract)
                  }
                >
                  Скачать
                </Button>,
              ]}
            >
              <List.Item.Meta
                title={
                  item.type === 'mandatory'
                    ? 'Обязательно к любому договору'
                    : contractLabel(item.contract, downloadOrder!)
                }
                description={
                  item.type === 'mandatory'
                    ? `К договору ${item.contract.number}`
                    : item.contract.number
                }
              />
            </List.Item>
          )}
        />
      </Modal>
      <OrderAttachmentsModal
        order={attachmentOrder}
        onClose={() => setAttachmentOrderId(undefined)}
      />
    </div>
  );
}, areOrdersTablePropsEqual);

function areOrdersTablePropsEqual(
  previous: OrdersTableProps,
  next: OrdersTableProps,
) {
  // Event handlers do not affect the rendered table and are recreated by the
  // page whenever watched form values change.
  return (
    previous.orders === next.orders &&
    previous.total === next.total &&
    previous.currentPage === next.currentPage &&
    previous.pageSize === next.pageSize &&
    previous.loading === next.loading &&
    previous.loadFailed === next.loadFailed &&
    previous.canCreate === next.canCreate &&
    previous.canDelete === next.canDelete &&
    previous.generatingContractId === next.generatingContractId
  );
}
