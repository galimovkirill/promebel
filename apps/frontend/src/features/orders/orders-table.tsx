import { Button, Space, Table, Tooltip, Typography } from 'antd';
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
  onGenerateContract,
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
  onGenerateContract: (contract: Contract) => void;
  onDelete: (order: Order) => void;
}) {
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
            const documentContracts = order.contracts.filter(
              (contract) =>
                contract.paymentScheme === 'regular' &&
                (contract.kind === 'furniture' ||
                  (order.customer?.type === 'legalEntity' &&
                    contract.kind === 'services')),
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
                {documentContracts.map((contract) => {
                  const hasCurrentDocument = Boolean(
                    contract.issuedAt && contract.latestDocument,
                  );
                  const isRegeneration = Boolean(
                    contract.latestDocument && !contract.issuedAt,
                  );
                  return hasCurrentDocument ? (
                    <Tooltip
                      key={contract.id}
                      title={`Скачать ${CONTRACT_KIND_LABELS[contract.kind].toLowerCase()}`}
                    >
                      <Button
                        size="small"
                        icon={<ActionIcon action="download" />}
                        aria-label={`Скачать договор ${contract.number}`}
                        onClick={() => onDownloadContract(contract)}
                      />
                    </Tooltip>
                  ) : canCreate ? (
                    <Tooltip
                      key={contract.id}
                      title={
                        isRegeneration
                          ? 'Сформировать договор заново'
                          : 'Сформировать договор'
                      }
                    >
                      <Button
                        size="small"
                        icon={<ActionIcon action="generate-document" />}
                        aria-label={`${
                          isRegeneration
                            ? 'Сформировать договор заново'
                            : 'Сформировать договор'
                        } ${contract.number}`}
                        loading={generatingContractId === contract.id}
                        onClick={() => onGenerateContract(contract)}
                      />
                    </Tooltip>
                  ) : null;
                })}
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
    </div>
  );
}
