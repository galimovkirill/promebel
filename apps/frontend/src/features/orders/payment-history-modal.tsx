import { useQuery } from '@tanstack/react-query';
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
import type { Contract, ContractPaymentList, Order } from '../../api/types';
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

export function PaymentHistoryModal({
  order,
  onClose,
  onChanged,
}: {
  order?: Order;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [contractId, setContractId] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<{
    amount: string;
    receivedAt: Dayjs;
    method?: string;
    purpose?: string;
  }>();

  useEffect(() => {
    if (!order) {
      setContractId(undefined);
      return;
    }
    setContractId(order.contracts[0]?.id);
    form.resetFields();
    form.setFieldValue('receivedAt', dayjs());
    setError(undefined);
  }, [form, order]);

  const query = useQuery({
    queryKey: queryKeys.contractPayments(contractId),
    queryFn: () =>
      api<ContractPaymentList>(`/contracts/${contractId}/payments`),
    enabled: !!contractId && !!order,
  });
  const selected = order?.contracts.find(
    (contract) => contract.id === contractId,
  );

  const submitPayment = async (values: {
    amount: string;
    receivedAt: Dayjs;
    method?: string;
    purpose?: string;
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
      form.resetFields();
      form.setFieldValue('receivedAt', dayjs());
      await query.refetch();
      onChanged();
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
            <Typography.Paragraph>
              Сумма договора:{' '}
              {rubleFormatter.format(Number(selected.totalAmount))}; оплачено:{' '}
              {rubleFormatter.format(
                Number(query.data?.paidAmount ?? selected.paidAmount),
              )}
              ; остаток:{' '}
              {rubleFormatter.format(
                Number(
                  calculateAdditionalPayment(
                    selected.totalAmount,
                    query.data?.paidAmount ?? selected.paidAmount,
                  ),
                ),
              )}
              .
            </Typography.Paragraph>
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
                  )}${payment.method ? ` · ${payment.method}` : ''}${payment.purpose ? ` · ${payment.purpose}` : ''}`}
                />
              </List.Item>
            )}
          />
          <Divider />
          <Typography.Title level={5}>Записать платёж</Typography.Title>
          {error && <Alert type="error" message={error} />}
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
                rules={[{ required: true, message: 'Укажите время платежа.' }]}
              >
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="method" label="Способ оплаты">
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="purpose" label="Назначение платежа">
                <Input maxLength={255} />
              </Form.Item>
            </div>
            <Button type="primary" htmlType="submit" loading={saving}>
              Записать платёж
            </Button>
          </Form>
        </>
      )}
    </Modal>
  );
}
