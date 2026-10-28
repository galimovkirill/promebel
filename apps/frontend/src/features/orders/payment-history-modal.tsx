import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  DatePicker,
  Divider,
  Form,
  List,
  Modal,
  Select,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type {
  Contract,
  ContractPaymentList,
  Order,
  PaymentRecipientList,
  User,
} from '../../api/types';
import { ROLE_LABELS } from '../../api/types';
import { canCreatePayment } from '../../auth/permissions';
import { MoneyInput } from '../../components/money-input';
import { UI_LOCALE } from '../../config/locale';
import {
  calculateAdditionalPayment,
  moneyRules,
  rubleFormatter,
} from './money';

const CONTRACT_KIND_LABELS: Record<Contract['kind'], string> = {
  furniture: 'Изделие',
  mattress: 'Матрас',
  services: 'Услуги',
};

const PAYMENT_METHOD_OPTIONS = ['Наличные', 'Безналичные', 'QR-код'].map(
  (value) => ({ value, label: value }),
);
const PAYMENT_PURPOSE_OPTIONS = ['Предоплата', 'Доплата'].map((value) => ({
  value,
  label: value,
}));

export function PaymentHistoryModal({
  order,
  currentUser,
  onClose,
  onChanged,
}: {
  order?: Order;
  currentUser?: User;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [contractId, setContractId] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const [form] = Form.useForm<{
    amount: string;
    receivedAt: Dayjs;
    method?: string;
    purpose?: string;
    recordedById?: string;
  }>();
  const canCreate = canCreatePayment(currentUser?.role);
  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    if (!order) {
      setContractId(undefined);
      return;
    }
    setContractId(order.contracts[0]?.id);
    if (canCreate) {
      form.resetFields();
      form.setFieldsValue({
        receivedAt: dayjs(),
        recordedById:
          currentUser?.role === 'designer' ? currentUser.id : undefined,
      });
    }
    setError(undefined);
  }, [canCreate, currentUser, form, order]);

  const query = useQuery({
    queryKey: queryKeys.contractPayments(contractId),
    queryFn: () =>
      api<ContractPaymentList>(`/contracts/${contractId}/payments`),
    enabled: !!contractId && !!order,
  });
  const recipientsQuery = useQuery({
    queryKey: queryKeys.paymentRecipients,
    queryFn: () => api<PaymentRecipientList>('/payment-recipients'),
    enabled: !!order && isAdmin,
  });
  const selected = order?.contracts.find(
    (contract) => contract.id === contractId,
  );

  const submitPayment = async (values: {
    amount: string;
    receivedAt: Dayjs;
    method?: string;
    purpose?: string;
    recordedById?: string;
  }) => {
    if (!contractId || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      await api(`/contracts/${contractId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          receivedAt: values.receivedAt.toISOString(),
        }),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.contractPayments(contractId),
      });
      form.resetFields();
      form.setFieldsValue({
        receivedAt: dayjs(),
        recordedById:
          currentUser?.role === 'designer' ? currentUser.id : undefined,
      });
      onChanged();
      onClose();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось записать платёж.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={order ? `Платежи по заказу ${order.number}` : 'Платежи'}
      open={!!order}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Закрыть</Button>}
      width={760}
      destroyOnHidden
    >
      {order && (
        <>
          <Select
            value={contractId}
            onChange={(value) => {
              setContractId(value);
              setError(undefined);
            }}
            aria-label="Договор"
            style={{ width: '100%', marginBottom: 16 }}
            options={order.contracts.map((contract) => ({
              value: contract.id,
              label: `${CONTRACT_KIND_LABELS[contract.kind]} — ${contract.number}`,
            }))}
          />
          {selected && (
            <dl
              className="payment-summary"
              aria-label="Сводка по оплате договора"
              aria-live="polite"
            >
              <div className="payment-summary-item">
                <dt>Сумма договора</dt>
                <dd>{rubleFormatter.format(Number(selected.totalAmount))}</dd>
              </div>
              <div className="payment-summary-item payment-summary-item-paid">
                <dt>Оплачено</dt>
                <dd>
                  {rubleFormatter.format(
                    Number(query.data?.paidAmount ?? selected.paidAmount),
                  )}
                </dd>
              </div>
              <div className="payment-summary-item payment-summary-item-balance">
                <dt>Остаток</dt>
                <dd>
                  {rubleFormatter.format(
                    Number(
                      calculateAdditionalPayment(
                        selected.totalAmount,
                        query.data?.paidAmount ?? selected.paidAmount,
                      ),
                    ),
                  )}
                </dd>
              </div>
            </dl>
          )}
          {query.isError && (
            <Alert
              type="error"
              message="Не удалось загрузить историю платежей."
              action={
                <Button onClick={() => void query.refetch()}>Повторить</Button>
              }
            />
          )}
          <List
            loading={query.isLoading}
            locale={{ emptyText: 'Платежей пока нет.' }}
            dataSource={query.data?.data ?? []}
            renderItem={(payment) => (
              <List.Item>
                <List.Item.Meta
                  title={`${payment.direction === 'refund' ? 'Возврат' : 'Платёж'} — ${rubleFormatter.format(Number(payment.amount))}`}
                  description={`${new Intl.DateTimeFormat(UI_LOCALE, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(
                    new Date(payment.receivedAt),
                  )}${payment.method ? ` · ${payment.method}` : ''}${payment.purpose ? ` · ${payment.purpose}` : ''} · Принял: ${payment.recordedBy.name}`}
                />
              </List.Item>
            )}
          />
          <Divider />
          {canCreate ? (
            <>
              <Typography.Title level={5}>Записать платёж</Typography.Title>
              {error && <Alert type="error" message={error} />}
              {recipientsQuery.isError && (
                <Alert
                  type="error"
                  message="Не удалось загрузить список сотрудников."
                  action={
                    <Button onClick={() => void recipientsQuery.refetch()}>
                      Повторить
                    </Button>
                  }
                />
              )}
              <Form form={form} layout="vertical" onFinish={submitPayment}>
                <div className="order-payment-grid">
                  <Form.Item
                    name="amount"
                    label="Сумма"
                    rules={moneyRules('сумму платежа')}
                  >
                    <MoneyInput />
                  </Form.Item>
                  <Form.Item
                    name="receivedAt"
                    label="Дата и время платежа"
                    rules={[
                      { required: true, message: 'Укажите время платежа.' },
                    ]}
                  >
                    <DatePicker
                      showTime
                      placeholder="Выберите дату и время"
                      style={{ width: '100%' }}
                    />
                  </Form.Item>
                  <Form.Item
                    name="method"
                    label="Способ оплаты"
                    rules={[
                      {
                        required: true,
                        message: 'Выберите способ оплаты.',
                      },
                    ]}
                  >
                    <Select
                      allowClear
                      placeholder="Выберите способ оплаты"
                      options={PAYMENT_METHOD_OPTIONS}
                    />
                  </Form.Item>
                  {selected?.kind !== 'services' && (
                    <Form.Item
                      name="purpose"
                      label="Назначение платежа"
                      preserve={false}
                      rules={[
                        {
                          required: true,
                          message: 'Выберите назначение платежа.',
                        },
                      ]}
                    >
                      <Select
                        allowClear
                        placeholder="Выберите назначение платежа"
                        options={PAYMENT_PURPOSE_OPTIONS}
                      />
                    </Form.Item>
                  )}
                  <Form.Item
                    name="recordedById"
                    label="Принял оплату"
                    rules={[
                      {
                        required: true,
                        message: 'Выберите сотрудника, принявшего оплату.',
                      },
                    ]}
                  >
                    <Select
                      disabled={!isAdmin}
                      loading={recipientsQuery.isLoading}
                      placeholder="Выберите сотрудника"
                      options={
                        isAdmin
                          ? recipientsQuery.data?.data.map((recipient) => ({
                              value: recipient.id,
                              label: `${recipient.name} — ${ROLE_LABELS[recipient.role]}`,
                            }))
                          : currentUser
                            ? [
                                {
                                  value: currentUser.id,
                                  label: `${currentUser.name} — ${ROLE_LABELS[currentUser.role]}`,
                                },
                              ]
                            : []
                      }
                    />
                  </Form.Item>
                </div>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={saving}
                  disabled={isAdmin && !recipientsQuery.data}
                >
                  Записать платёж
                </Button>
              </Form>
            </>
          ) : (
            <Alert
              type="info"
              message="Для вашей роли доступен только просмотр платежей."
            />
          )}
        </>
      )}
    </Modal>
  );
}
