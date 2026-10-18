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

const CONTRACT_KIND_LABELS: Record<Contract['kind'], string> = {
  furniture: 'Изделие',
  mattress: 'Матрас',
  services: 'Услуги',
};

function documentContractsForOrder(order: Order) {
  return order.contracts.filter(
    (contract) =>
      contract.paymentScheme === 'regular' &&
      (contract.kind === 'furniture' ||
        (order.customer?.type === 'legalEntity' &&
          contract.kind === 'services')),
  );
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
  onDelete: (order: Order) => void;
}) {
  const [downloadOrderId, setDownloadOrderId] = useState<string>();
  const downloadOrder = orders.find((order) => order.id === downloadOrderId);
  const downloadableContracts = downloadOrder
    ? documentContractsForOrder(downloadOrder).filter(
        (contract) =>
          canCreate || Boolean(contract.issuedAt && contract.latestDocument),
      )
    : [];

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
        scroll={{ x: 970 }}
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
          title="Номер заказа"
          dataIndex="number"
          render={(value: string) => (
            <Typography.Text strong>{value}</Typography.Text>
          )}
        />
        <Table.Column<Order>
          title="Дата оформления"
          dataIndex="orderDate"
          width={156}
          render={(value: string) => formatOrderDate(value)}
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
          render={(value: string, order) => (
            <Button type="link" onClick={() => onOpenPayments(order)}>
              {rubleFormatter.format(Number(value))}
            </Button>
          )}
        />
        <Table.Column<Order>
          title="Действия"
          key="actions"
          width={140}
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
          dataSource={downloadableContracts}
          renderItem={(contract) => (
            <List.Item
              actions={[
                <Button
                  key="download"
                  icon={<ActionIcon action="download" />}
                  aria-label={`Скачать договор ${contract.number}`}
                  loading={generatingContractId === contract.id}
                  onClick={() => onDownloadContract(contract)}
                >
                  Скачать
                </Button>,
              ]}
            >
              <List.Item.Meta
                title={CONTRACT_KIND_LABELS[contract.kind]}
                description={contract.number}
              />
            </List.Item>
          )}
        />
      </Modal>
    </div>
  );
}
