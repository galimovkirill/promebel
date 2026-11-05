import {
  useCreate,
  useGetIdentity,
  useTable,
  useUpdate,
} from '@refinedev/core';
import type { HttpError } from '@refinedev/core';
import {
  Alert,
  App,
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useState } from 'react';
import type {
  CreateShowroom,
  Showroom,
  UpdateShowroom,
  User,
} from '../../api/types';
import { canAdminister } from '../../auth/permissions';
import { ActionIcon } from '../../components/action-icon';
import { formatPhoneNumber, PhoneInput } from '../../components/phone-input';
import { ShowroomPaymentDetails } from '../../components/showroom-payment-details';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';

type ShowroomForm = CreateShowroom;

export function ShowroomsPage() {
  const { data: user } = useGetIdentity<User>();
  const canManage = canAdminister(user?.role);
  const {
    tableQuery,
    result,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = useTable<Showroom>({
    resource: 'showrooms',
    pagination: { pageSize: 25 },
    syncWithLocation: true,
  });
  const { mutate: create, mutation: createMutation } = useCreate<
    Showroom,
    HttpError,
    CreateShowroom
  >();
  const { mutate: update, mutation: updateMutation } = useUpdate<
    Showroom,
    HttpError,
    UpdateShowroom
  >();
  const { message } = App.useApp();
  const [form] = Form.useForm<ShowroomForm>();
  const [editing, setEditing] = useState<Showroom>();
  const [viewingPayment, setViewingPayment] = useState<Showroom>();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const pending = createMutation.isPending || updateMutation.isPending;

  const close = () => {
    if (pending) return;
    setOpen(false);
    setEditing(undefined);
    setError(undefined);
    form.resetFields();
  };
  const openCreate = () => {
    if (!canManage) return;
    setEditing(undefined);
    setError(undefined);
    form.resetFields();
    setOpen(true);
  };
  const openEdit = (showroom: Showroom) => {
    if (!canManage) return;
    setEditing(showroom);
    setError(undefined);
    form.setFieldsValue({
      code: showroom.code,
      name: showroom.name,
      address: showroom.address,
      phoneNumber: showroom.phoneNumber,
      paymentUrl: showroom.paymentUrl,
    });
    setOpen(true);
  };
  const submit = (values: ShowroomForm) => {
    if (!canManage) return;
    setError(undefined);
    const normalized = {
      ...values,
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      address: values.address?.trim() || null,
      phoneNumber: values.phoneNumber?.trim() || null,
      paymentUrl: values.paymentUrl?.trim() || null,
    };
    const wasEditing = Boolean(editing);
    const onSuccess = () => {
      setOpen(false);
      setEditing(undefined);
      setError(undefined);
      form.resetFields();
      if (!wasEditing) setCurrentPage(1);
      void message.success(wasEditing ? 'Салон обновлён.' : 'Салон создан.');
    };
    const onError = (requestError: HttpError) => setError(requestError.message);
    if (editing) {
      update(
        {
          resource: 'showrooms',
          id: editing.id,
          values: { ...normalized, version: editing.version },
          successNotification: false,
          errorNotification: false,
        },
        { onSuccess, onError },
      );
    } else {
      create(
        {
          resource: 'showrooms',
          values: normalized,
          successNotification: false,
          errorNotification: false,
        },
        { onSuccess, onError },
      );
    }
  };
  const setActive = (showroom: Showroom, isActive: boolean) => {
    if (!canManage) return;
    update(
      {
        resource: 'showrooms',
        id: showroom.id,
        values: { isActive, version: showroom.version },
        successNotification: false,
        errorNotification: false,
      },
      {
        onSuccess: () =>
          void message.success(
            isActive ? 'Салон возвращён в работу.' : 'Салон архивирован.',
          ),
        onError: (requestError) => void message.error(requestError.message),
      },
    );
  };

  return (
    <section className="showrooms-page" aria-labelledby="showrooms-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">СПРАВОЧНИКИ</span>
          <Typography.Title id="showrooms-title" level={1}>
            Салоны
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Места оформления заказов клиентов.
          </Typography.Paragraph>
        </div>
        {canManage && (
          <Button type="primary" size="large" onClick={openCreate}>
            Создать салон
          </Button>
        )}
      </div>
      {tableQuery.isError && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          role="alert"
          message="Не удалось загрузить салоны. Попробуйте ещё раз."
          action={
            <Button onClick={() => void tableQuery.refetch()}>Повторить</Button>
          }
        />
      )}
      <div className="table-card">
        <div className="table-caption">
          <Typography.Text strong>Все салоны</Typography.Text>
          <Typography.Text type="secondary">
            Салонов:{' '}
            {new Intl.NumberFormat(UI_LOCALE).format(result.total ?? 0)}
          </Typography.Text>
        </div>
        <Table<Showroom>
          rowKey="id"
          dataSource={result.data}
          loading={tableQuery.isLoading}
          scroll={{ x: 900 }}
          locale={{
            emptyText: tableQuery.isError
              ? 'Салоны недоступны'
              : canManage
                ? 'Салонов пока нет. Создайте первый салон.'
                : 'Салонов пока нет.',
          }}
          pagination={{
            current: currentPage,
            pageSize,
            total: result.total,
            onChange: (page, size) => {
              setCurrentPage(size === pageSize ? page : 1);
              setPageSize(size);
            },
            showSizeChanger: { 'aria-label': 'Записей на странице' },
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            itemRender: russianPaginationItemRender,
          }}
        >
          <Table.Column<Showroom>
            title="Код"
            dataIndex="code"
            width={130}
            render={(code: string) => (
              <Typography.Text strong>{code}</Typography.Text>
            )}
          />
          <Table.Column<Showroom> title="Название" dataIndex="name" />
          <Table.Column<Showroom> title="Адрес" dataIndex="address" />
          <Table.Column<Showroom>
            title="Телефон"
            dataIndex="phoneNumber"
            render={(value: string | null) => formatPhoneNumber(value) || '—'}
            width={170}
          />
          <Table.Column<Showroom>
            title="Оплата"
            key="payment"
            width={130}
            render={(_, showroom) => (
              <Button
                size="small"
                onClick={() => setViewingPayment(showroom)}
                aria-label={`Оплата в салоне ${showroom.name}`}
              >
                {showroom.paymentUrl ? 'Показать QR' : 'Нет ссылки'}
              </Button>
            )}
          />
          <Table.Column<Showroom>
            title="Статус"
            dataIndex="isActive"
            width={130}
            render={(isActive: boolean) => (
              <Tag color={isActive ? 'green' : 'default'}>
                {isActive ? 'Работает' : 'В архиве'}
              </Tag>
            )}
          />
          {canManage && (
            <Table.Column<Showroom>
              title="Действия"
              key="actions"
              width={130}
              fixed="right"
              render={(_, showroom) => (
                <Space size={4}>
                  <Tooltip title="Редактировать салон">
                    <Button
                      size="small"
                      icon={<ActionIcon action="edit" />}
                      aria-label={`Редактировать салон ${showroom.name}`}
                      onClick={() => openEdit(showroom)}
                    />
                  </Tooltip>
                  <Button
                    size="small"
                    disabled={updateMutation.isPending}
                    onClick={() => setActive(showroom, !showroom.isActive)}
                    aria-label={`${showroom.isActive ? 'Архивировать' : 'Вернуть в работу'} салон ${showroom.name}`}
                  >
                    {showroom.isActive ? 'Архив' : 'Вернуть'}
                  </Button>
                </Space>
              )}
            />
          )}
        </Table>
      </div>
      <Modal
        title={viewingPayment ? `Оплата — ${viewingPayment.name}` : 'Оплата'}
        open={!!viewingPayment}
        onCancel={() => setViewingPayment(undefined)}
        footer={
          <Button onClick={() => setViewingPayment(undefined)}>Закрыть</Button>
        }
        destroyOnHidden
      >
        <ShowroomPaymentDetails paymentUrl={viewingPayment?.paymentUrl} />
      </Modal>
      <Drawer
        title={editing ? 'Редактировать салон' : 'Создать салон'}
        open={canManage && open}
        onClose={close}
        width={480}
        closeIcon={<span aria-label="Закрыть">×</span>}
        closable={{ 'aria-label': 'Закрыть', disabled: pending }}
        maskClosable={!pending}
      >
        {error && (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            message={error}
            role="alert"
          />
        )}
        <Form<ShowroomForm>
          form={form}
          layout="vertical"
          onFinish={submit}
          requiredMark={false}
          disabled={pending}
          noValidate
        >
          <Form.Item
            name="code"
            label="Код"
            extra="Буквы, цифры, дефис и подчёркивание."
            rules={[
              { required: true, whitespace: true, message: 'Введите код.' },
              { max: 32, message: 'Введите не более 32 символов.' },
              {
                pattern: /^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9_-]*$/u,
                message: 'Используйте буквы, цифры, дефис и подчёркивание.',
              },
            ]}
          >
            <Input maxLength={32} autoComplete="off" placeholder="MSK-01" />
          </Form.Item>
          <Form.Item
            name="name"
            label="Название"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Введите название салона.',
              },
              { max: 255, message: 'Введите не более 255 символов.' },
            ]}
          >
            <Input
              maxLength={255}
              autoComplete="organization"
              placeholder="Например, Салон на Ленинском"
            />
          </Form.Item>
          <Form.Item
            name="address"
            label="Адрес"
            rules={[{ max: 1000, message: 'Введите не более 1000 символов.' }]}
          >
            <Input.TextArea
              rows={3}
              maxLength={1000}
              autoComplete="street-address"
              placeholder="Город, улица, дом"
            />
          </Form.Item>
          <Form.Item
            name="phoneNumber"
            label="Телефон"
            rules={[
              {
                pattern: /^(?:\+7\d{10}|\+7 \(\d{3}\) \d{3}-\d{2}-\d{2})$/,
                message: 'Введите российский номер телефона полностью.',
              },
            ]}
          >
            <PhoneInput />
          </Form.Item>
          <Form.Item
            name="paymentUrl"
            label="Ссылка на оплату"
            extra="Постоянная ссылка банка. QR-код формируется автоматически."
            rules={[
              {
                validator: async (_, value?: string) => {
                  if (!value?.trim()) return;
                  try {
                    const url = new URL(value.trim());
                    if (
                      !['https:', 'http:'].includes(url.protocol) ||
                      url.username ||
                      url.password ||
                      new TextEncoder().encode(value.trim()).length > 2048
                    )
                      throw new Error();
                  } catch {
                    throw new Error(
                      'Введите ссылку http:// или https:// без логина и пароля, не более 2048 байт.',
                    );
                  }
                },
              },
            ]}
          >
            <Input
              maxLength={2048}
              placeholder="https://…"
              autoComplete="off"
            />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={pending}
            aria-busy={pending}
            block
          >
            {editing ? 'Сохранить изменения' : 'Создать салон'}
          </Button>
        </Form>
      </Drawer>
    </section>
  );
}
