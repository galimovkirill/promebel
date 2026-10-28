import { useCreate, useTable } from '@refinedev/core';
import type { HttpError } from '@refinedev/core';
import {
  Alert,
  App,
  Button,
  Drawer,
  Form,
  Input,
  Select,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import type { CreateUser, Role, User } from '../../api/types';
import { ROLE_LABELS } from '../../api/types';
import { UI_LOCALE } from '../../config/locale';
import { PasswordInput } from '../../components/password-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';

export function UsersPage() {
  const {
    tableQuery,
    result,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = useTable<User>({
    resource: 'users',
    pagination: { pageSize: 25 },
    syncWithLocation: true,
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
  const { mutate: create, mutation } = useCreate<User, HttpError, CreateUser>();
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [form] = Form.useForm<CreateUser>();
  const close = () => {
    if (!mutation.isPending) {
      setOpen(false);
      setError(undefined);
      form.resetFields();
    }
  };
  const submit = (values: CreateUser) => {
    setError(undefined);
    create(
      {
        resource: 'users',
        values,
        successNotification: false,
        errorNotification: false,
      },
      {
        onSuccess: () => {
          setOpen(false);
          form.resetFields();
          void message.success(
            'Пользователь создан и уже может войти в систему.',
          );
        },
        onError: (error) => setError(error.message),
      },
    );
  };
  return (
    <section className="users-page" aria-labelledby="users-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">АДМИНИСТРИРОВАНИЕ</span>
          <Typography.Title id="users-title" level={1}>
            Пользователи
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Управляйте доступом сотрудников к системе фабрики.
          </Typography.Paragraph>
        </div>
        <Button
          type="primary"
          size="large"
          onClick={() => {
            setError(undefined);
            setOpen(true);
          }}
        >
          Создать пользователя
        </Button>
      </div>
      <div className="table-card">
        <div className="table-caption">
          <Typography.Text strong>Все пользователи</Typography.Text>
          <Typography.Text type="secondary">
            Учётных записей:{' '}
            {new Intl.NumberFormat(UI_LOCALE).format(result.total ?? 0)}
          </Typography.Text>
        </div>
        <Table<User>
          {...tableProps}
          rowKey="id"
          scroll={{ x: 650 }}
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
        </Table>
      </div>
      <Drawer
        title="Создать пользователя"
        open={open}
        onClose={close}
        closable={{ 'aria-label': 'Закрыть' }}
        closeIcon={<span aria-label="Закрыть">×</span>}
        width={440}
        forceRender
      >
        <Typography.Paragraph type="secondary">
          Пользователь сможет сразу войти в систему с указанной почтой и
          паролем.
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
        <Form<CreateUser>
          noValidate
          form={form}
          layout="vertical"
          onFinish={submit}
          initialValues={{ role: 'designer' }}
          requiredMark={false}
          disabled={mutation.isPending}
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
              { required: true, message: 'Введите пароль.' },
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
              options={Object.entries(ROLE_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            aria-label="Создать пользователя"
            aria-busy={mutation.isPending}
            loading={mutation.isPending}
            block
          >
            Создать пользователя
          </Button>
        </Form>
      </Drawer>
    </section>
  );
}
