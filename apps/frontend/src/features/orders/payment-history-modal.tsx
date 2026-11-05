import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  DatePicker,
  Divider,
  Form,
  Input,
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
  Showroom,
  User,
} from '../../api/types';
import { ROLE_LABELS } from '../../api/types';
import { canCreatePayment } from '../../auth/permissions';
import { MoneyInput } from '../../components/money-input';
import {
  MISSING_PAYMENT_SHOWROOM,
  ShowroomPaymentDetails,
} from '../../components/showroom-payment-details';
import { UI_LOCALE } from '../../config/locale';
import {
  calculateAdditionalPayment,
  formatKopecks,
  moneyRules,
  moneyToKopecks,
  rubleFormatter,
} from './money';

function formatScheduleDate(value: string) {
  return new Intl.DateTimeFormat(UI_LOCALE, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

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
    installmentScheduleItemId?: string;
    recordedById?: string;
  }>();
  const purpose = Form.useWatch('purpose', form);
  const method = Form.useWatch('method', form);
  const qrSelected = method === 'QR-код';
  const showroomQuery = useQuery({
    queryKey: queryKeys.showrooms.detail(order?.showroom?.id),
    queryFn: () => api<Showroom>(`/showrooms/${order!.showroom!.id}`),
    enabled: !!order?.showroom && qrSelected,
    staleTime: 0,
  });
  const qrUnavailable =
    qrSelected &&
    (!order?.showroom ||
      showroomQuery.isFetching ||
      showroomQuery.isError ||
      !showroomQuery.data?.paymentUrl);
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
  const nextInstallment = selected?.installmentPlan?.schedule.find(
    (item) => Number(item.balance) > 0,
  );
  const reversedPaymentIds = new Set(
    (query.data?.data ?? [])
      .filter((payment) => payment.direction === 'refund')
      .map((payment) => payment.reversesId)
      .filter((paymentId): paymentId is string => Boolean(paymentId)),
  );
  const paidPrepaymentKopecks = (query.data?.data ?? []).reduce(
    (total, payment) => {
      if (
        payment.direction !== 'receipt' ||
        payment.purpose !== 'Предоплата' ||
        reversedPaymentIds.has(payment.id)
      )
        return total;
      return total + (moneyToKopecks(payment.amount) ?? 0n);
    },
    0n,
  );
  const requiredPrepaymentKopecks =
    moneyToKopecks(selected?.requiredPrepayment) ?? 0n;
  const prepaymentRemainingKopecks =
    requiredPrepaymentKopecks > paidPrepaymentKopecks
      ? requiredPrepaymentKopecks - paidPrepaymentKopecks
      : 0n;
  const isPrepaymentPaid = prepaymentRemainingKopecks === 0n;
  const prepaymentRemaining = formatKopecks(prepaymentRemainingKopecks);
  const paymentPurposeOptions =
    selected?.paymentScheme === 'installment'
      ? [
          {
            value: 'Предоплата',
            label: 'Предоплата',
            disabled: isPrepaymentPaid,
          },
          ...(selected.installmentPlan?.firstPaymentDate
            ? [
                {
                  value: 'Рассрочка',
                  label: 'Рассрочка',
                  disabled: !isPrepaymentPaid || !nextInstallment,
                },
              ]
            : []),
        ]
      : PAYMENT_PURPOSE_OPTIONS.map((option) => ({
          ...option,
          disabled:
            option.value === 'Предоплата'
              ? isPrepaymentPaid
              : !isPrepaymentPaid,
        }));

  useEffect(() => {
    if (purpose === 'Предоплата') {
      form.setFieldValue('amount', prepaymentRemaining);
    }
    if (purpose === 'Рассрочка') {
      void form.validateFields(['amount']).catch(() => undefined);
    }
  }, [form, prepaymentRemaining, purpose]);

  const submitPayment = async (values: {
    amount: string;
    receivedAt: Dayjs;
    method?: string;
    purpose?: string;
    installmentScheduleItemId?: string;
    recordedById?: string;
  }) => {
    if (!contractId || saving || qrUnavailable) return;
    setSaving(true);
    setError(undefined);
    try {
      await api(`/contracts/${contractId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          installmentScheduleItemId:
            values.purpose === 'Рассрочка' ? nextInstallment?.id : undefined,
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
              form.setFieldsValue({
                purpose: undefined,
                installmentScheduleItemId: undefined,
              });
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
                  )}${payment.method ? ` · ${payment.method}` : ''}${payment.purpose ? ` · ${payment.purpose}` : ''}${payment.installmentDueDate ? ` · По графику: ${new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${payment.installmentDueDate}T00:00:00Z`))}` : ''} · Принял: ${payment.recordedBy.name}`}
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
                    extra={
                      purpose === 'Предоплата'
                        ? `Остаток по предоплате — ${rubleFormatter.format(Number(prepaymentRemaining))}`
                        : purpose === 'Рассрочка' && nextInstallment
                          ? `Минимальная сумма платежа — ${rubleFormatter.format(Number(nextInstallment.balance))}`
                          : undefined
                    }
                    rules={[
                      ...moneyRules('сумму платежа'),
                      {
                        validator: async (_, value: unknown) => {
                          if (purpose === 'Предоплата' && value != null) {
                            const valueKopecks = moneyToKopecks(String(value));
                            if (
                              valueKopecks != null &&
                              valueKopecks > prepaymentRemainingKopecks
                            ) {
                              throw new Error(
                                `Сумма не может превышать остаток предоплаты ${rubleFormatter.format(Number(prepaymentRemaining))}.`,
                              );
                            }
                          }
                          if (
                            purpose !== 'Рассрочка' ||
                            !nextInstallment ||
                            value == null
                          )
                            return;
                          const valueKopecks = moneyToKopecks(String(value));
                          const minimumKopecks = moneyToKopecks(
                            nextInstallment.balance,
                          );
                          if (
                            valueKopecks != null &&
                            minimumKopecks != null &&
                            valueKopecks < minimumKopecks
                          ) {
                            throw new Error(
                              `Сумма платежа должна быть не меньше ${rubleFormatter.format(Number(nextInstallment.balance))}.`,
                            );
                          }
                        },
                      },
                    ]}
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
                      extra={
                        !isPrepaymentPaid
                          ? 'Сначала полностью внесите обязательную предоплату.'
                          : undefined
                      }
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
                        options={paymentPurposeOptions}
                      />
                    </Form.Item>
                  )}
                  {purpose === 'Рассрочка' && nextInstallment && (
                    <Form.Item
                      label="Платёж по графику"
                      htmlFor="installment-schedule-payment"
                    >
                      <Input
                        id="installment-schedule-payment"
                        aria-label="Платёж по графику"
                        value={`Платёж №${nextInstallment.sequence} — ${formatScheduleDate(nextInstallment.dueDate)}`}
                        disabled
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
                {qrSelected && (
                  <div style={{ marginBottom: 16 }}>
                    {!order.showroom ? (
                      <Alert
                        type="error"
                        showIcon
                        role="alert"
                        message={MISSING_PAYMENT_SHOWROOM}
                      />
                    ) : showroomQuery.isFetching ? (
                      <Typography.Paragraph role="status">
                        Загрузка ссылки на оплату…
                      </Typography.Paragraph>
                    ) : showroomQuery.isError ? (
                      <Alert
                        type="error"
                        showIcon
                        role="alert"
                        message="Не удалось загрузить ссылку на оплату."
                        action={
                          <Button onClick={() => void showroomQuery.refetch()}>
                            Повторить
                          </Button>
                        }
                      />
                    ) : (
                      <>
                        <Typography.Paragraph strong>
                          Салон: {showroomQuery.data?.name}
                        </Typography.Paragraph>
                        <ShowroomPaymentDetails
                          paymentUrl={showroomQuery.data?.paymentUrl}
                        />
                      </>
                    )}
                  </div>
                )}
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={saving}
                  aria-label="Записать платёж"
                  aria-busy={saving}
                  disabled={qrUnavailable || (isAdmin && !recipientsQuery.data)}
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
