import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useInvalidate } from '@refinedev/core';
import { Alert, App, Button, Form, Input, Modal, Select } from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import type { Customer, CreateCustomer, UpdateCustomer } from '../../api/types';
import { queryKeys } from '../../api/query-keys';
import { PhoneInput } from '../../components/phone-input';

export function CustomerFormModal({
  open,
  customer,
  onCancel,
  onSaved,
  title = 'Создать заказчика',
  successMessage = 'Заказчик создан.',
}: {
  open: boolean;
  customer?: Customer;
  onCancel: () => void;
  onSaved: (customer: Customer) => void;
  title?: string;
  successMessage?: string;
}) {
  const [error, setError] = useState<string>();
  const [form] = Form.useForm<CreateCustomer>();
  const customerType = Form.useWatch('type', form) ?? 'individual';
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  const save = useMutation({
    mutationFn: (values: CreateCustomer | UpdateCustomer) =>
      api<Customer>(
        customer
          ? `/customers/${encodeURIComponent(customer.id)}`
          : '/customers',
        {
          method: customer ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...values,
            ...(customer ? { version: customer.version } : {}),
            ...(values.type === 'individual'
              ? {
                  middleName: values.middleName || null,
                  email: values.email || null,
                  passportNumber: values.passportNumber || null,
                  passportIssuedBy: values.passportIssuedBy || null,
                }
              : {}),
          }),
        },
      ),
    onSuccess: (savedCustomer) => {
      form.resetFields();
      setError(undefined);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.orderCustomers.all,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
      if (customer)
        void invalidate({
          resource: 'orders',
          invalidates: ['list', 'detail'],
        });
      onSaved(savedCustomer);
      void message.success(successMessage);
    },
    onError: (error: Error) => setError(error.message),
  });
  const close = () => {
    if (save.isPending) return;
    setError(undefined);
    form.resetFields();
    onCancel();
  };
  return (
    <Modal
      title={title}
      open={open}
      onCancel={close}
      footer={
        <div className="order-form-actions">
          <Button onClick={close} disabled={save.isPending}>
            Отмена
          </Button>
          <Button
            type="primary"
            onClick={() => form.submit()}
            loading={save.isPending}
            aria-label={customer ? 'Сохранить изменения' : title}
            aria-busy={save.isPending}
          >
            {customer ? 'Сохранить изменения' : title}
          </Button>
        </div>
      }
      destroyOnHidden
      width={480}
      style={{ top: 24 }}
      styles={{
        body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' },
      }}
      closeIcon={<span aria-label="Закрыть">×</span>}
      closable={{ 'aria-label': 'Закрыть', disabled: save.isPending }}
      maskClosable={!save.isPending}
      keyboard={!save.isPending}
    >
      {error && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          role="alert"
          message={error}
        />
      )}
      <Form<CreateCustomer>
        name={customer ? 'edit-customer' : 'create-customer'}
        initialValues={
          customer
            ? {
                firstName: customer.firstName,
                lastName: customer.lastName,
                middleName: customer.middleName,
                phoneNumber: customer.phoneNumber,
                email: customer.email,
                passportNumber: customer.passportNumber,
                passportIssuedBy: customer.passportIssuedBy,
                type: customer.type,
                legalName: customer.legalName,
                inn: customer.inn,
                kpp: customer.kpp,
                ogrn: customer.ogrn,
                bik: customer.bik,
                settlementAccount: customer.settlementAccount,
                bankName: customer.bankName,
                directorName: customer.directorName,
              }
            : { type: 'individual' }
        }
        form={form}
        layout="vertical"
        requiredMark={false}
        disabled={save.isPending}
        noValidate
        onFinish={(values) => {
          if (!save.isPending) {
            setError(undefined);
            save.mutate(values);
          }
        }}
      >
        <Form.Item
          name="type"
          label="Тип клиента"
          rules={[{ required: true, message: 'Выберите тип клиента.' }]}
        >
          <Select
            disabled={!!customer && !customer.canChangeType}
            options={[
              { value: 'individual', label: 'Физическое лицо' },
              { value: 'legalEntity', label: 'Юридическое лицо' },
            ]}
          />
        </Form.Item>
        {customer && !customer.canChangeType && (
          <Alert
            className="form-alert customer-type-alert"
            type="info"
            showIcon
            role="note"
            message="Тип клиента нельзя изменить после создания связанного заказа."
          />
        )}
        {customerType === 'individual' ? (
          <>
            {(
              [
                ['firstName', 'Имя'],
                ['lastName', 'Фамилия'],
                ['middleName', 'Отчество'],
              ] as const
            ).map(([name, label]) => (
              <Form.Item
                key={name}
                name={name}
                label={label}
                rules={[
                  ...(name === 'middleName'
                    ? []
                    : [
                        {
                          required: true,
                          whitespace: true,
                          message:
                            name === 'firstName'
                              ? 'Введите имя.'
                              : 'Введите фамилию.',
                        },
                      ]),
                  { max: 255, message: 'Введите не более 255 символов.' },
                ]}
              >
                <Input
                  maxLength={255}
                  placeholder={
                    name === 'firstName'
                      ? 'Например, Иван'
                      : name === 'lastName'
                        ? 'Например, Иванов'
                        : 'Например, Иванович'
                  }
                  autoComplete={
                    name === 'firstName'
                      ? 'given-name'
                      : name === 'lastName'
                        ? 'family-name'
                        : 'additional-name'
                  }
                />
              </Form.Item>
            ))}
            <Form.Item
              name="phoneNumber"
              label="Номер телефона"
              rules={[
                { required: true, message: 'Введите номер телефона.' },
                {
                  pattern: /^(?:\+7\d{10}|\+7 \(\d{3}\) \d{3}-\d{2}-\d{2})$/,
                  message: 'Введите российский номер телефона полностью.',
                },
              ]}
            >
              <PhoneInput />
            </Form.Item>
            <Form.Item
              name="email"
              label="Электронная почта"
              rules={[
                {
                  type: 'email',
                  transform: (value: string) => value?.trim(),
                  message: 'Введите корректный адрес электронной почты.',
                },
                { max: 254, message: 'Введите не более 254 символов.' },
              ]}
            >
              <Input
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="Например, client@example.ru"
              />
            </Form.Item>
            <Form.Item
              name="passportNumber"
              label="Серия и номер паспорта"
              rules={[{ max: 32, message: 'Введите не более 32 символов.' }]}
            >
              <Input
                maxLength={32}
                autoComplete="off"
                placeholder="Например, 4510 123456"
              />
            </Form.Item>
            <Form.Item
              name="passportIssuedBy"
              label="Кем выдан"
              rules={[{ max: 255, message: 'Введите не более 255 символов.' }]}
            >
              <Input
                maxLength={255}
                autoComplete="off"
                placeholder="Орган, выдавший паспорт"
              />
            </Form.Item>
          </>
        ) : (
          <>
            <Form.Item
              name="legalName"
              label="Наименование юридического лица"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Введите наименование.',
                },
                { max: 255, message: 'Введите не более 255 символов.' },
              ]}
            >
              <Input maxLength={255} placeholder="Например, ООО «Компания»" />
            </Form.Item>
            {(
              [
                ['inn', 'ИНН', 10],
                ['kpp', 'КПП', 9],
                ['ogrn', 'ОГРН', 13],
                ['bik', 'БИК', 9],
                ['settlementAccount', 'Расчётный счёт', 20],
              ] as const
            ).map(([name, label, length]) => (
              <Form.Item
                key={name}
                name={name}
                label={label}
                rules={[
                  { required: true, message: `Введите ${label}.` },
                  {
                    pattern: new RegExp(`^\\d{${length}}$`),
                    message: `${label} должен содержать ${length} цифр.`,
                  },
                ]}
              >
                <Input
                  inputMode="numeric"
                  maxLength={length}
                  placeholder={`${length} цифр`}
                />
              </Form.Item>
            ))}
            <Form.Item
              name="bankName"
              label="Наименование банка"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Введите наименование банка.',
                },
                { max: 255, message: 'Введите не более 255 символов.' },
              ]}
            >
              <Input maxLength={255} placeholder="Например, ПАО Сбербанк" />
            </Form.Item>
            <Form.Item
              name="directorName"
              label="Генеральный директор"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Введите ФИО генерального директора.',
                },
                { max: 255, message: 'Введите не более 255 символов.' },
              ]}
            >
              <Input
                maxLength={255}
                placeholder="Например, Иванов Иван Иванович"
              />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}
