import { Button, List, Modal, Space, Table, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import type { Contract, Order } from '../../api/types';
import { ActionIcon } from '../../components/action-icon';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';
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

export function OrdersTable({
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
}: {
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
}) {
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
        scroll={{ x: 1260 }}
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
          title="Дата оформления"
          dataIndex="orderDate"
          width={156}
          render={(value: string) => formatOrderDate(value)}
        />
        <Table.Column<Order>
          title="Салон"
          dataIndex="showroom"
          width={120}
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
          width={180}
          render={(value: string) => shortEmployeeName(value)}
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
}
