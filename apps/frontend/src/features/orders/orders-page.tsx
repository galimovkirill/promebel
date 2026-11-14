import { useDelete, useGetIdentity, useTable } from '@refinedev/core';
import type { HttpError } from '@refinedev/core';
import { Alert, App, Button, Modal, Typography } from 'antd';
import { useState } from 'react';
import { api, downloadApiFile } from '../../api/client';
import type { Contract, Order, User } from '../../api/types';
import { canCreateOrder, canDeleteOrder } from '../../auth/permissions';
import { OrderModal } from './order-modal';
import { PaymentHistoryModal } from './payment-history-modal';
import { OrdersTable } from './orders-table';
import { OrdersFilters } from './orders-filters';

export function OrdersPage() {
  const {
    tableQuery,
    result,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
    filters,
    setFilters,
  } = useTable<Order>({
    resource: 'orders',
    pagination: { pageSize: 25 },
    syncWithLocation: true,
    queryOptions: { staleTime: 5_000 },
  });
  const { message } = App.useApp();
  const { data: user } = useGetIdentity<User>();
  const canCreate = canCreateOrder(user?.role);
  const { mutate: remove, mutation: deleteMutation } = useDelete<
    Order,
    HttpError
  >();
  const [editing, setEditing] = useState<Order>();
  const [deleteTarget, setDeleteTarget] = useState<Order>();
  const [deleteError, setDeleteError] = useState<string>();
  const [paymentOrder, setPaymentOrder] = useState<Order>();
  const [generatingContractId, setGeneratingContractId] = useState<string>();
  const [documentError, setDocumentError] = useState<string>();
  const [open, setOpen] = useState(false);
  const openEdit = (order: Order) => {
    setEditing(order);
    setOpen(true);
  };
  const confirmDelete = () => {
    if (!deleteTarget || deleteMutation.isPending) return;
    setDeleteError(undefined);
    remove(
      {
        resource: 'orders',
        id: deleteTarget.id,
        successNotification: false,
        errorNotification: false,
      },
      {
        onSuccess: () => {
          setDeleteTarget(undefined);
          if (result.data.length === 1 && currentPage > 1)
            setCurrentPage(currentPage - 1);
          void message.success('Заказ удалён.');
        },
        onError: (error) => setDeleteError(error.message),
      },
    );
  };
  const downloadContract = async (contract: Contract) => {
    try {
      await downloadApiFile(
        `/contracts/${contract.id}/documents/latest`,
        `Договор_${contract.number}.pdf`,
      );
      return true;
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось скачать договор.',
      );
      return false;
    }
  };
  const generateInstallmentSchedule = async (order: Order) => {
    try {
      await api(`/orders/${order.id}/installment-schedule`, {
        method: 'POST',
      });
      await tableQuery.refetch();
      void message.success('График платежей сформирован.');
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать график платежей.',
      );
    }
  };
  const downloadOrGenerateContract = async (
    contract: Contract,
    savedOnly = false,
    expectedOrderVersion?: number,
  ) => {
    if (
      (savedOnly ||
        (expectedOrderVersion === undefined && contract.issuedAt)) &&
      contract.latestDocument
    ) {
      await downloadContract(contract);
      return;
    }
    setGeneratingContractId(contract.id);
    setDocumentError(undefined);
    try {
      await api<void>(`/contracts/${contract.id}/documents`, {
        method: 'POST',
        body: JSON.stringify({ expectedOrderVersion }),
      });
      await tableQuery.refetch();
      void message.success('Договор сформирован.');
      await downloadContract(contract);
    } catch (requestError) {
      setDocumentError(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать договор.',
      );
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать договор.',
      );
    } finally {
      setGeneratingContractId(undefined);
    }
  };
  const downloadMandatoryContract = async (contract: Contract) => {
    try {
      await downloadApiFile(
        `/contracts/${contract.id}/documents/mandatory/latest`,
        `Обязательно_к_договору_${contract.number}.pdf`,
      );
      return true;
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось скачать обязательный договор.',
      );
      return false;
    }
  };
  const downloadOrGenerateMandatoryContract = async (
    contract: Contract,
    savedOnly = false,
    expectedOrderVersion?: number,
  ) => {
    if (
      (savedOnly ||
        (expectedOrderVersion === undefined && contract.mandatoryIssuedAt)) &&
      contract.latestMandatoryDocument
    ) {
      await downloadMandatoryContract(contract);
      return;
    }
    setGeneratingContractId(`mandatory:${contract.id}`);
    setDocumentError(undefined);
    try {
      await api<void>(`/contracts/${contract.id}/documents/mandatory`, {
        method: 'POST',
        body: JSON.stringify({ expectedOrderVersion }),
      });
      await tableQuery.refetch();
      void message.success('Обязательный договор сформирован.');
      await downloadMandatoryContract(contract);
    } catch (requestError) {
      setDocumentError(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать обязательный договор.',
      );
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать обязательный договор.',
      );
    } finally {
      setGeneratingContractId(undefined);
    }
  };
  return (
    <section className="orders-page" aria-labelledby="orders-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">УПРАВЛЕНИЕ ПРОИЗВОДСТВОМ</span>
          <Typography.Title id="orders-title" level={1}>
            Заказы
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Договоры и стоимость заказов.
          </Typography.Paragraph>
        </div>
        {canCreate && (
          <Button
            type="primary"
            size="large"
            data-onboarding="create-order"
            onClick={() => {
              setEditing(undefined);
              setOpen(true);
            }}
          >
            Создать заказ
          </Button>
        )}
      </div>
      {tableQuery.isError && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          role="alert"
          message="Не удалось загрузить заказы. Попробуйте ещё раз."
          action={
            <Button onClick={() => void tableQuery.refetch()}>Повторить</Button>
          }
        />
      )}
      <div data-onboarding="order-filters">
        <OrdersFilters
          filters={filters}
          loading={tableQuery.isFetching}
          onChange={(nextFilters) => {
            setCurrentPage(1);
            setFilters(nextFilters, 'replace');
          }}
        />
      </div>
      <div data-onboarding="orders-table">
        <OrdersTable
          orders={result.data}
          total={result.total ?? 0}
          currentPage={currentPage}
          pageSize={pageSize}
          loading={tableQuery.isLoading}
          loadFailed={tableQuery.isError}
          canCreate={canCreate}
          canDelete={canDeleteOrder(user?.role)}
          canManageTemplates={user?.role === 'admin'}
          generatingContractId={generatingContractId}
          documentError={documentError}
          onRefreshDocuments={async () => {
            const refreshed = await tableQuery.refetch();
            setDocumentError(
              refreshed.isError
                ? 'Не удалось обновить заказы. Повторите загрузку.'
                : undefined,
            );
          }}
          onPageChange={(page, size) => {
            setCurrentPage(size === pageSize ? page : 1);
            setPageSize(size);
          }}
          onEdit={openEdit}
          onOpenPayments={setPaymentOrder}
          onDownloadContract={(contract, savedOnly, version) =>
            void downloadOrGenerateContract(contract, savedOnly, version)
          }
          onDownloadMandatoryContract={(contract, savedOnly, version) =>
            void downloadOrGenerateMandatoryContract(
              contract,
              savedOnly,
              version,
            )
          }
          onDelete={(order) => {
            setDeleteError(undefined);
            setDeleteTarget(order);
          }}
          onGenerateInstallmentSchedule={(order) =>
            void generateInstallmentSchedule(order)
          }
        />
      </div>
      <OrderModal
        open={open}
        editing={editing}
        canCreate={canCreate}
        onClose={() => setOpen(false)}
        onSaved={(created) => {
          if (created) setCurrentPage(1);
        }}
      />
      <PaymentHistoryModal
        order={paymentOrder}
        currentUser={user}
        onClose={() => setPaymentOrder(undefined)}
        onChanged={() => void tableQuery.refetch()}
      />
      <Modal
        title="Удалить заказ"
        open={!!deleteTarget}
        destroyOnHidden
        onOk={confirmDelete}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTarget(undefined);
        }}
        okText="Удалить"
        cancelText="Отмена"
        okButtonProps={{
          danger: true,
          'aria-label': 'Удалить',
          'aria-busy': deleteMutation.isPending,
        }}
        confirmLoading={deleteMutation.isPending}
        cancelButtonProps={{ disabled: deleteMutation.isPending }}
        closable={{
          'aria-label': 'Закрыть',
          disabled: deleteMutation.isPending,
        }}
        maskClosable={!deleteMutation.isPending}
        keyboard={!deleteMutation.isPending}
      >
        <Typography.Paragraph>
          Заказ «{deleteTarget?.contractNumber}» будет удалён. Это действие
          нельзя отменить.
        </Typography.Paragraph>
        {deleteError && (
          <Alert type="error" role="alert" message={deleteError} />
        )}
      </Modal>
    </section>
  );
}
