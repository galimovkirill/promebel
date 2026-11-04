import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useGetIdentity } from '@refinedev/core';
import {
  Alert,
  App,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Space,
  Table,
  Tooltip,
  Typography,
} from 'antd';
import { useState } from 'react';
import { api } from '../../api/client';
import type { Customer, CustomerPage, User } from '../../api/types';
import { UI_LOCALE } from '../../config/locale';
import { CustomerFormModal } from '../customers/customer-form-modal';
import { FilterPanel } from '../../components/filter-panel';
import { PassportNumberInput } from '../../components/passport-number-input';
import { ActionIcon } from '../../components/action-icon';
import { customerName } from '../customers/customer-display';
import { canDeleteCustomer } from '../../auth/permissions';
import { queryKeys } from '../../api/query-keys';
import { formatPhoneNumber, PhoneInput } from '../../components/phone-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';

type ClientFilters = {
  fullName?: string;
  type?: Customer['type'];
  phone?: string;
  passportNumber?: string;
  inn?: string;
  kpp?: string;
};

export function ClientsPage() {
  const [filterForm] = Form.useForm<ClientFilters>();
  const [filters, setFilters] = useState<ClientFilters>({});
  const filterCount = Object.values(filters).filter(Boolean).length;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Customer>();
  const [deleteTarget, setDeleteTarget] = useState<Customer>();
  const [deleteError, setDeleteError] = useState<string>();
  const { data: user } = useGetIdentity<User>();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (customer: Customer) =>
      api<void>(`/customers/${encodeURIComponent(customer.id)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setDeleteTarget(undefined);
      setDeleteError(undefined);
      if (page > 1 && query.data?.data.length === 1) setPage(page - 1);
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.orderCustomers.all,
      });
      void message.success('Клиент удалён.');
    },
    onError: (error: Error) => setDeleteError(error.message),
  });
  const search = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  for (const [key, value] of Object.entries(filters)) {
    if (value) search.set(key, value);
  }
  const query = useQuery({
    queryKey: queryKeys.clients.page(page, pageSize, search.toString()),
    queryFn: () => api<CustomerPage>(`/customers/page?${search}`),
  });
  return (
    <section className="clients-page" aria-labelledby="clients-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">КЛИЕНТСКАЯ БАЗА</span>
          <Typography.Title id="clients-title" level={1}>
            Клиенты
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Физические лица и реквизиты юридических лиц.
          </Typography.Paragraph>
        </div>
        <Button
          type="primary"
          size="large"
          onClick={() => {
            setEditing(undefined);
            setCreating(true);
          }}
        >
          Добавить клиента
        </Button>
      </div>
      <Form
        form={filterForm}
        layout="vertical"
        onFinish={(values: ClientFilters) => {
          setFilters(
            Object.fromEntries(
              Object.entries(values).map(([key, value]) => [
                key,
                value?.trim(),
              ]),
            ),
          );
          setPage(1);
        }}
      >
        <FilterPanel
          activeCount={filterCount}
          loading={query.isFetching}
          onReset={() => {
            filterForm.resetFields();
            setFilters({});
            setPage(1);
          }}
        >
          <div className="filter-panel-grid">
            <Form.Item label="ФИО" name="fullName">
              <Input
                allowClear
                maxLength={767}
                placeholder="Фамилия, имя или отчество"
              />
            </Form.Item>
            <Form.Item label="Тип клиента" name="type">
              <Select
                allowClear
                placeholder="Все типы"
                options={[
                  { value: 'individual', label: 'Физическое лицо' },
                  { value: 'legalEntity', label: 'Юридическое лицо' },
                ]}
              />
            </Form.Item>
            <Form.Item label="Телефон" name="phone">
              <PhoneInput allowClear />
            </Form.Item>
            <Form.Item label="Серия и номер паспорта" name="passportNumber">
              <PassportNumberInput allowClear />
            </Form.Item>
            <Form.Item label="ИНН" name="inn">
              <Input allowClear maxLength={10} />
            </Form.Item>
            <Form.Item label="КПП" name="kpp">
              <Input allowClear maxLength={9} />
            </Form.Item>
          </div>
        </FilterPanel>
      </Form>
      {query.isError && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          role="alert"
          message="Не удалось загрузить клиентов."
          description={query.error.message}
          action={
            <Button onClick={() => void query.refetch()}>Повторить</Button>
          }
        />
      )}
      <div className="table-card" aria-busy={query.isFetching}>
        <div className="table-caption">
          <Typography.Text strong>Все клиенты</Typography.Text>
          <Typography.Text type="secondary">
            Клиентов:{' '}
            {query.data && !query.isError
              ? new Intl.NumberFormat(UI_LOCALE).format(query.data.total)
              : '—'}
          </Typography.Text>
        </div>
        <Table<Customer>
          rowKey="id"
          dataSource={query.isError ? [] : (query.data?.data ?? [])}
          loading={{ spinning: query.isFetching, tip: 'Загрузка клиентов' }}
          scroll={{ x: 1064 }}
          locale={{
            emptyText: query.isError
              ? 'Список клиентов недоступен'
              : filterCount > 0
                ? 'Клиенты не найдены'
                : 'Клиентов пока нет',
          }}
          pagination={{
            current: page,
            pageSize,
            total: query.data?.total ?? 0,
            showSizeChanger: { 'aria-label': 'Записей на странице' },
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            onChange: (nextPage, size) => {
              setPage(size === pageSize ? nextPage : 1);
              setPageSize(size);
            },
            itemRender: russianPaginationItemRender,
          }}
        >
          <Table.Column<Customer>
            title="Клиент"
            key="name"
            width={260}
            render={(_, customer) => (
              <Typography.Text strong>{customerName(customer)}</Typography.Text>
            )}
          />
          <Table.Column<Customer>
            title="Тип"
            key="type"
            width={160}
            render={(_, customer) =>
              customer.type === 'legalEntity'
                ? 'Юридическое лицо'
                : 'Физическое лицо'
            }
          />
          <Table.Column<Customer>
            title="Телефон / ИНН"
            key="contact"
            width={200}
            render={(_, customer) =>
              customer.type === 'legalEntity'
                ? customer.inn
                : formatPhoneNumber(customer.phoneNumber)
            }
          />
          <Table.Column<Customer>
            title="Паспорт / КПП"
            key="document"
            width={220}
            render={(_, customer) =>
              (customer.type === 'legalEntity'
                ? customer.kpp
                : customer.passportNumber) ?? '—'
            }
          />
          <Table.Column<Customer>
            title="Кем выдан / ОГРН"
            key="details"
            width={280}
            render={(_, customer) =>
              (customer.type === 'legalEntity'
                ? customer.ogrn
                : customer.passportIssuedBy) ?? '—'
            }
          />
          <Table.Column<Customer>
            title="Действия"
            key="actions"
            fixed="right"
            width={104}
            render={(_, customer) => (
              <Space>
                <Tooltip title="Редактировать клиента">
                  <Button
                    size="small"
                    icon={<ActionIcon action="edit" />}
                    aria-label={`Редактировать клиента ${customerName(customer)}`}
                    onClick={() => {
                      setEditing(customer);
                      setCreating(true);
                    }}
                  />
                </Tooltip>
                {canDeleteCustomer(user?.role) && (
                  <Tooltip title="Удалить клиента">
                    <Button
                      danger
                      size="small"
                      icon={<ActionIcon action="delete" />}
                      aria-label={`Удалить клиента ${customerName(customer)}`}
                      onClick={() => {
                        setDeleteError(undefined);
                        setDeleteTarget(customer);
                      }}
                    />
                  </Tooltip>
                )}
              </Space>
            )}
          />
        </Table>
      </div>
      <CustomerFormModal
        key={editing?.id ?? 'create'}
        open={creating}
        customer={editing}
        onCancel={() => {
          setCreating(false);
          setEditing(undefined);
        }}
        title={editing ? 'Редактировать клиента' : 'Добавить клиента'}
        successMessage={editing ? 'Изменения сохранены.' : 'Клиент добавлен.'}
        onSaved={() => {
          setCreating(false);
          if (!editing) setPage(1);
          setEditing(undefined);
        }}
      />
      <Modal
        title="Удалить клиента?"
        open={!!deleteTarget}
        onCancel={() => {
          if (!remove.isPending) {
            setDeleteTarget(undefined);
            setDeleteError(undefined);
          }
        }}
        closeIcon={<span aria-label="Закрыть">×</span>}
        closable={{ 'aria-label': 'Закрыть', disabled: remove.isPending }}
        maskClosable={!remove.isPending}
        keyboard={!remove.isPending}
        footer={
          <div className="order-form-actions">
            <Button
              disabled={remove.isPending}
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
              loading={remove.isPending}
              aria-label="Удалить клиента"
              aria-busy={remove.isPending}
              onClick={() => {
                if (deleteTarget && !remove.isPending) {
                  setDeleteError(undefined);
                  remove.mutate(deleteTarget);
                }
              }}
            >
              Удалить клиента
            </Button>
          </div>
        }
      >
        <Typography.Paragraph>
          Клиент «{deleteTarget ? customerName(deleteTarget) : ''}» будет
          удалён. Это действие нельзя отменить.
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
