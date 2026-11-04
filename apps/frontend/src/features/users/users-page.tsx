import {
  useCreate,
  useDelete,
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
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useState } from 'react';
import type { CreateUser, Role, UpdateUser, User } from '../../api/types';
import { ROLE_LABELS } from '../../api/types';
import { cacheCurrentUser } from '../../api/query-client';
import { ActionIcon } from '../../components/action-icon';
import { UI_LOCALE } from '../../config/locale';
import { PasswordInput } from '../../components/password-input';
import { UsersFilters } from './users-filters';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';

export function UsersPage() {
  const { data: currentUser } = useGetIdentity<User>();
  const {
    tableQuery,
    result,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
    filters,
    setFilters,
  } = useTable<User>({
    resource: 'users',
    pagination: { pageSize: 25 },
    syncWithLocation: true,
    errorNotification: false,
  });
  const tableProps = {
    dataSource: result.data,
    loading: tableQuery.isLoading,
    pagination: {
      current: currentPage,
      pageSize,
      total: result.total,
      onChange: (page: number, size: number) => {
        setCurrentPage(size === pageSize ? page : 1);
        setPageSize(size);
      },
    },
  };
  const { mutate: create, mutation: createMutation } = useCreate<
    User,
    HttpError,
    CreateUser
  >();
  const { mutate: update, mutation: updateMutation } = useUpdate<
    User,
    HttpError,
    UpdateUser
  >();
  const { mutate: remove, mutation: deleteMutation } = useDelete<
    User,
    HttpError
  >();
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User>();
  const [deleteTarget, setDeleteTarget] = useState<User>();
  const [error, setError] = useState<string>();
  const [deleteError, setDeleteError] = useState<string>();
  const [form] = Form.useForm<UpdateUser>();
  const pending = createMutation.isPending || updateMutation.isPending;
  const close = () => {
    if (!pending) {
      setOpen(false);
      setEditing(undefined);
      setError(undefined);
      form.resetFields();
    }
  };
  const openCreate = () => {
    setEditing(undefined);
    setError(undefined);
    form.resetFields();
    form.setFieldValue('role', 'designer');
    setOpen(true);
  };
  const openEdit = (user: User) => {
    setEditing(user);
    setError(undefined);
    form.setFieldsValue({
      firstName: user.firstName,
      lastName: user.lastName,
      middleName: user.middleName ?? undefined,
      email: user.email,
      role: user.role,
      password: undefined,
    });
    setOpen(true);
  };
  const submit = (values: UpdateUser) => {
    setError(undefined);
    const normalized = { ...values, password: values.password || undefined };
    const onSuccess = () => {
      setOpen(false);
      setEditing(undefined);
      form.resetFields();
      void message.success(
        editing
          ? 'Данные сотрудника обновлены.'
          : 'Сотрудник создан и уже может войти в систему.',
      );
    };
    const onError = (requestError: HttpError) => setError(requestError.message);
    if (editing) {
      update(
        {
          resource: 'users',
          id: editing.id,
          values: normalized,
          successNotification: false,
          errorNotification: false,
        },
        {
          onSuccess: (result) => {
            if (editing.id === currentUser?.id) cacheCurrentUser(result.data);
            onSuccess();
          },
          onError,
        },
      );
    } else {
      create(
        {
          resource: 'users',
          values: normalized as CreateUser,
          successNotification: false,
          errorNotification: false,
        },
        { onSuccess, onError },
      );
    }
  };
  return (
    <section className="users-page" aria-labelledby="users-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">АДМИНИСТРИРОВАНИЕ</span>
          <Typography.Title id="users-title" level={1}>
            Сотрудники
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Управляйте доступом сотрудников к системе фабрики.
          </Typography.Paragraph>
        </div>
        <Button type="primary" size="large" onClick={openCreate}>
          Создать сотрудника
        </Button>
      </div>
      {tableQuery.isError && (
        <Alert
          className="page-alert"
          type="error"
          showIcon
          message="Не удалось загрузить сотрудников. Попробуйте ещё раз."
          action={
            <Button onClick={() => void tableQuery.refetch()}>Повторить</Button>
          }
        />
      )}
      <UsersFilters
        filters={filters}
        loading={tableQuery.isFetching}
        onChange={(nextFilters) => {
          setCurrentPage(1);
          setFilters(nextFilters, 'replace');
        }}
      />
      <div className="table-card">
        <div className="table-caption">
          <Typography.Text strong>Все сотрудники</Typography.Text>
          <Typography.Text type="secondary">
            Учётных записей:{' '}
            {new Intl.NumberFormat(UI_LOCALE).format(result.total ?? 0)}
          </Typography.Text>
        </div>
        <Table<User>
          {...tableProps}
          rowKey="id"
          scroll={{ x: 780 }}
          pagination={{
            ...tableProps.pagination,
            showSizeChanger: { 'aria-label': 'Записей на странице' },
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            itemRender: russianPaginationItemRender,
          }}
        >
          <Table.Column<User>
            title="ФИО"
            dataIndex="name"
            render={(name: string) => (
              <Typography.Text strong>{name}</Typography.Text>
            )}
          />
          <Table.Column<User> title="Электронная почта" dataIndex="email" />
          <Table.Column<User>
            title="Роль"
            dataIndex="role"
            render={(role: Role) => (
              <Tag color={role === 'admin' ? 'green' : 'default'}>
                {ROLE_LABELS[role]}
              </Tag>
            )}
          />
          <Table.Column<User>
            title="Дата создания"
            dataIndex="createdAt"
            render={(value: string) =>
              new Intl.DateTimeFormat(UI_LOCALE, {
                dateStyle: 'medium',
              }).format(new Date(value))
            }
          />
          <Table.Column<User>
            title="Действия"
            key="actions"
            fixed="right"
            width={104}
            render={(_, user) => (
              <Space size={4}>
                <Tooltip title="Редактировать сотрудника">
                  <Button
                    size="small"
                    icon={<ActionIcon action="edit" />}
                    aria-label={`Редактировать сотрудника ${user.name}`}
                    onClick={() => openEdit(user)}
                  />
                </Tooltip>
                {user.id !== currentUser?.id && (
                  <Tooltip title="Удалить сотрудника">
                    <Button
                      danger
                      size="small"
                      icon={<ActionIcon action="delete" />}
                      aria-label={`Удалить сотрудника ${user.name}`}
                      onClick={() => {
                        setDeleteError(undefined);
                        setDeleteTarget(user);
                      }}
                    />
                  </Tooltip>
                )}
              </Space>
            )}
          />
        </Table>
      </div>
      <Drawer
        title={editing ? 'Редактировать сотрудника' : 'Создать сотрудника'}
        open={open}
        onClose={close}
        closable={{ 'aria-label': 'Закрыть' }}
        closeIcon={<span aria-label="Закрыть">×</span>}
        width={440}
        forceRender
      >
        <Typography.Paragraph type="secondary">
          {editing
            ? 'Оставьте пароль пустым, если его не нужно менять.'
            : 'Сотрудник сможет сразу войти в систему с указанной почтой и паролем.'}
        </Typography.Paragraph>
        {error && (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            message={error}
            role="alert"
          />
        )}
        <Form<UpdateUser>
          noValidate
          form={form}
          layout="vertical"
          onFinish={submit}
          requiredMark={false}
          disabled={pending}
        >
          <Form.Item
            name="lastName"
            label="Фамилия"
            rules={[
              { required: true, whitespace: true, message: 'Введите фамилию.' },
              {
                max: 255,
                message: 'Фамилия должна содержать не более 255 символов.',
              },
            ]}
          >
            <Input
              autoComplete="family-name"
              maxLength={255}
              placeholder="Например, Иванов"
            />
          </Form.Item>
          <Form.Item
            name="firstName"
            label="Имя"
            rules={[
              { required: true, whitespace: true, message: 'Введите имя.' },
              {
                max: 255,
                message: 'Имя должно содержать не более 255 символов.',
              },
            ]}
          >
            <Input
              autoComplete="given-name"
              maxLength={255}
              placeholder="Например, Иван"
            />
          </Form.Item>
          <Form.Item
            name="middleName"
            label="Отчество"
            rules={[
              {
                max: 255,
                message: 'Отчество должно содержать не более 255 символов.',
              },
            ]}
          >
            <Input
              autoComplete="additional-name"
              maxLength={255}
              placeholder="Например, Иванович"
            />
          </Form.Item>
          <Form.Item
            name="email"
            label="Электронная почта"
            rules={[
              { required: true, message: 'Введите электронную почту.' },
              {
                type: 'email',
                message: 'Введите корректный адрес электронной почты.',
              },
            ]}
          >
            <Input
              type="email"
              autoComplete="off"
              maxLength={254}
              placeholder="name@company.ru"
            />
          </Form.Item>
          <Form.Item
            name="password"
            label="Пароль"
            extra="Не менее 8 символов. Максимум зависит от языка: до 72 латинских или 36 русских букв."
            rules={[
              {
                required: !editing,
                message: 'Введите пароль.',
              },
              {
                min: 8,
                message: 'Пароль должен содержать не менее 8 символов.',
              },
              {
                validator: async (_, value: unknown) => {
                  if (
                    typeof value === 'string' &&
                    new TextEncoder().encode(value).length > 72
                  )
                    throw new Error('Пароль слишком длинный. Сократите его.');
                },
              },
            ]}
          >
            <PasswordInput autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="role"
            label="Роль"
            rules={[{ required: true, message: 'Выберите роль.' }]}
          >
            <Select
              disabled={editing?.id === currentUser?.id}
              options={Object.entries(ROLE_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            aria-label={editing ? 'Сохранить сотрудника' : 'Создать сотрудника'}
            aria-busy={pending}
            loading={pending}
            block
          >
            {editing ? 'Сохранить' : 'Создать сотрудника'}
          </Button>
        </Form>
      </Drawer>
      <Modal
        title="Удалить сотрудника?"
        open={!!deleteTarget}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setDeleteTarget(undefined);
            setDeleteError(undefined);
          }
        }}
        closeIcon={<span aria-label="Закрыть">×</span>}
        closable={{
          'aria-label': 'Закрыть',
          disabled: deleteMutation.isPending,
        }}
        maskClosable={!deleteMutation.isPending}
        keyboard={!deleteMutation.isPending}
        footer={
          <div className="order-form-actions">
            <Button
              disabled={deleteMutation.isPending}
              onClick={() => {
                setDeleteTarget(undefined);
                setDeleteError(undefined);
              }}
            >
              Отмена
            </Button>
            <Button
              danger
              type="primary"
              loading={deleteMutation.isPending}
              aria-label="Удалить сотрудника"
              aria-busy={deleteMutation.isPending}
              onClick={() => {
                if (!deleteTarget || deleteMutation.isPending) return;
                setDeleteError(undefined);
                remove(
                  {
                    resource: 'users',
                    id: deleteTarget.id,
                    successNotification: false,
                    errorNotification: false,
                  },
                  {
                    onSuccess: () => {
                      setDeleteTarget(undefined);
                      void message.success('Сотрудник удалён.');
                    },
                    onError: (requestError) =>
                      setDeleteError(requestError.message),
                  },
                );
              }}
            >
              Удалить сотрудника
            </Button>
          </div>
        }
      >
        <Typography.Paragraph>
          Сотрудник «{deleteTarget?.name ?? ''}» больше не сможет войти в
          систему. Это действие нельзя отменить.
        </Typography.Paragraph>
        {deleteError && (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            role="alert"
            message={deleteError}
          />
        )}
      </Modal>
    </section>
  );
}
