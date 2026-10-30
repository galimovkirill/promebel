import { useQuery } from '@tanstack/react-query';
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
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import {
  ELEVATOR_LABELS,
  type Contract,
  type ContractPaymentList,
  type Order,
} from '../../api/types';
import { ActionIcon } from '../../components/action-icon';
import { formatPhoneNumber } from '../../components/phone-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';
import { customerName } from '../customers/customer-display';
import { formatOrderDate } from './order-date';
import { rubleFormatter } from './money';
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

const contractKindLabels: Record<Contract['kind'], string> = {
  furniture: 'Изделие',
  mattress: 'Матрас',
  services: 'Услуги',
};

const serviceLineLabels: Record<
  Contract['serviceLines'][number]['kind'],
  string
> = {
  delivery: 'Доставка',
  assembly: 'Сборка',
  lifting: 'Подъём',
  other: 'Прочее',
};

function money(value: string) {
  return rubleFormatter.format(Number(value));
}

const installmentStatusLabels = {
  upcoming: 'Ожидается',
  partial: 'Частично оплачен',
  due_today: 'Срок сегодня',
  overdue: 'Просрочен',
  paid: 'Оплачен',
} as const;

function ContractPaymentHistory({ contract }: { contract: Contract }) {
  const query = useQuery({
    queryKey: queryKeys.contractPayments(contract.id),
    queryFn: () =>
      api<ContractPaymentList>(`/contracts/${contract.id}/payments`),
    retry: false,
  });

  return (
    <article
      className="order-payment-history"
      aria-label={`История платежей по договору ${contract.number}`}
    >
      <div className="order-contract-heading">
        <Typography.Text strong>
          {contractKindLabels[contract.kind]}
        </Typography.Text>
        <Typography.Text code>{contract.number}</Typography.Text>
      </div>
      {query.isError ? (
        <Alert
          type="error"
          message="Не удалось загрузить историю платежей."
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : (
        <List
          size="small"
          loading={query.isLoading}
          locale={{ emptyText: 'Платежей пока нет.' }}
          dataSource={query.data?.data ?? []}
          renderItem={(payment) => (
            <List.Item>
              <List.Item.Meta
                title={
                  <Typography.Text
                    type={payment.direction === 'refund' ? 'danger' : undefined}
                    strong
                  >
                    {payment.direction === 'refund' ? 'Возврат' : 'Платёж'} —{' '}
                    {money(payment.amount)}
                  </Typography.Text>
                }
                description={
                  <Space direction="vertical" size={2}>
                    <Typography.Text type="secondary">
                      {new Intl.DateTimeFormat(UI_LOCALE, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(payment.receivedAt))}
                      {payment.method ? ` · ${payment.method}` : ''}
                      {payment.purpose ? ` · ${payment.purpose}` : ''}
                    </Typography.Text>
                    <Typography.Text type="secondary">
                      Принял: {payment.recordedBy.name}
                    </Typography.Text>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      )}
    </article>
  );
}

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
      <section aria-labelledby={`order-${order.id}-general`}>
        <Typography.Title level={5} id={`order-${order.id}-general`}>
          Заказ и заказчик
        </Typography.Title>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label="Заказчик">
            {customer ? customerName(customer) : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Тип заказчика">
            {customer
              ? customer.type === 'legalEntity'
                ? 'Юридическое лицо'
                : 'Физическое лицо'
              : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Телефон">
            {formatPhoneNumber(customer?.phoneNumber) || 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Электронная почта">
            {customer?.email ?? 'Не указана'}
          </Descriptions.Item>
          {customer?.type === 'legalEntity' && (
            <>
              <Descriptions.Item label="ИНН">
                {customer.inn ?? 'Не указан'}
              </Descriptions.Item>
              <Descriptions.Item label="КПП">
                {customer.kpp ?? 'Не указан'}
              </Descriptions.Item>
            </>
          )}
          <Descriptions.Item label="Салон">
            {order.showroom
              ? `${order.showroom.name} (${order.showroom.code})`
              : 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Адрес салона">
            {order.showroom?.address ?? 'Не указан'}
          </Descriptions.Item>
          <Descriptions.Item label="Создал заказ">
            {order.createdBy.name}
          </Descriptions.Item>
          <Descriptions.Item label="Срок изготовления">
            {order.hasFurniture
              ? `${new Intl.NumberFormat(UI_LOCALE).format(order.productionDays)} раб. дн.`
              : 'Не применяется'}
          </Descriptions.Item>
        </Descriptions>
      </section>

      {order.hasInstallment && installmentPlan && (
        <section aria-labelledby={`order-${order.id}-installments`}>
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
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
          <Descriptions.Item label="Стоимость изделия">
            {money(order.productCost)}
          </Descriptions.Item>
          <Descriptions.Item label="Доставка">
            {money(order.deliveryCost)}
          </Descriptions.Item>
          <Descriptions.Item label="Сборка">
            {money(order.assemblyCost)}
          </Descriptions.Item>
          <Descriptions.Item label="Подъём">
            {money(order.liftingCost)}
          </Descriptions.Item>
          <Descriptions.Item label="Предоплата по изделию">
            {money(order.prepayment)}
          </Descriptions.Item>
          <Descriptions.Item label="Общая стоимость">
            {money(order.totalCost)}
          </Descriptions.Item>
          <Descriptions.Item label="Оплачено">
            {money(order.paidAmount)}
          </Descriptions.Item>
          <Descriptions.Item label="Остаток">
            {money(order.balance)}
          </Descriptions.Item>
          <Descriptions.Item label="Рассрочка">
            {order.hasInstallment && order.installmentPeriod
              ? `${order.installmentPeriod} мес., ${money(order.installmentMonthlyPayment ?? '0')} в месяц`
              : 'Нет'}
          </Descriptions.Item>
        </Descriptions>
      </section>

      <section aria-labelledby={`order-${order.id}-contracts`}>
        <Typography.Title level={5} id={`order-${order.id}-contracts`}>
          Договоры
        </Typography.Title>
        <div className="order-contracts-grid">
          {order.contracts.map((contract) => (
            <article className="order-contract-details" key={contract.id}>
              <div className="order-contract-heading">
                <Typography.Text strong>
                  {contractKindLabels[contract.kind]}
                </Typography.Text>
                <Typography.Text code>{contract.number}</Typography.Text>
              </div>
              <Descriptions size="small" column={1} colon={false}>
                <Descriptions.Item label="Дата">
                  {formatOrderDate(contract.contractDate)}
                </Descriptions.Item>
                <Descriptions.Item label="Сумма">
                  {money(contract.totalAmount)}
                </Descriptions.Item>
                <Descriptions.Item label="Оплачено">
                  {money(contract.paidAmount)}
                </Descriptions.Item>
                <Descriptions.Item label="Остаток">
                  {money(contract.balance)}
                </Descriptions.Item>
                {contract.installmentPlan && (
                  <Descriptions.Item label="Рассрочка">
                    {contract.installmentPlan.period} мес. ×{' '}
                    {money(contract.installmentPlan.monthlyPayment)}
                  </Descriptions.Item>
                )}
                {contract.mattressDetails && (
                  <Descriptions.Item label="Матрас">
                    {contract.mattressDetails.series},{' '}
                    {contract.mattressDetails.widthMm} ×{' '}
                    {contract.mattressDetails.lengthMm} мм,{' '}
                    {contract.mattressDetails.quantity} шт., чехол «
                    {contract.mattressDetails.cover}»
                  </Descriptions.Item>
                )}
                {contract.serviceLines.map((line) => (
                  <Descriptions.Item
                    label={line.description ?? serviceLineLabels[line.kind]}
                    key={line.id}
                  >
                    {money(line.lineTotal)}
                  </Descriptions.Item>
                ))}
              </Descriptions>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby={`order-${order.id}-payments`}>
        <Typography.Title level={5} id={`order-${order.id}-payments`}>
          История платежей
        </Typography.Title>
        <div className="order-payment-history-grid">
          {order.contracts.map((contract) => (
            <ContractPaymentHistory contract={contract} key={contract.id} />
          ))}
        </div>
      </section>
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
        scroll={{ x: 1100 }}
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
          title="Базовый номер договора"
          dataIndex="number"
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
          align="right"
          width={180}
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
          align="right"
          width={180}
          render={(value: string) => (
            <Typography.Text>
              {rubleFormatter.format(Number(value))}
            </Typography.Text>
          )}
        />
        <Table.Column<Order>
          title="Салон"
          dataIndex="showroom"
          width={140}
          render={(showroom: Order['showroom']) =>
            showroom ? (
              <Tooltip
                title={
                  <div>
                    <div>{showroom.name}</div>
                    <div>{showroom.address ?? 'Адрес не указан'}</div>
                  </div>
                }
              >
                <Typography.Text>{showroom.code}</Typography.Text>
              </Tooltip>
            ) : (
              '—'
            )
          }
        />
        <Table.Column<Order>
          title="Дизайнер"
          dataIndex={['createdBy', 'name']}
          width={200}
          render={(value: string) => shortEmployeeName(value)}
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
