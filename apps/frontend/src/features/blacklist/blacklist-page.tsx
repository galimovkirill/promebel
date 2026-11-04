import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useGetIdentity } from '@refinedev/core';
import {
  Alert,
  App,
  Button,
  DatePicker,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tooltip,
  Typography,
} from 'antd';
import type { Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type {
  BlacklistEntry,
  BlacklistEntryList,
  BlacklistOrderOptions,
  BlacklistRequestSummary,
  CreateBlacklistEntry,
  OrderList,
  UpdateBlacklistEntry,
  User,
} from '../../api/types';
import { canAccess } from '../../auth/permissions';
import { ActionIcon } from '../../components/action-icon';
import { FilterPanel } from '../../components/filter-panel';
import { formatPhoneNumber, PhoneInput } from '../../components/phone-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';
import { CustomerSelect } from '../orders/customer-select';

import { BlacklistRequests } from './blacklist-requests';

type CreationMode = 'customer' | 'manual';
type EntryForm = CreateBlacklistEntry;
type EditEntryForm = UpdateBlacklistEntry;
type FilterForm = {
  fullName?: string;
  phone?: string;
  orderNumber?: string;
  createdAt?: [Dayjs, Dayjs];
};

function toSearch(values: FilterForm, page: number, pageSize: number) {
  const search = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  for (const key of ['fullName', 'phone', 'orderNumber'] as const) {
    const value = values[key]?.trim();
    if (value) search.set(key, value);
  }
  if (values.createdAt) {
    search.set('createdFrom', values.createdAt[0].format('YYYY-MM-DD'));
    search.set('createdTo', values.createdAt[1].format('YYYY-MM-DD'));
  }
  return search.toString();
}

function activeCount(values: FilterForm) {
  return (
    ['fullName', 'phone', 'orderNumber'].filter((key) =>
      Boolean(values[key as keyof FilterForm]),
    ).length + (values.createdAt ? 1 : 0)
  );
}

function formatCreatedAt(value: string) {
  return new Intl.DateTimeFormat(UI_LOCALE, {
    dateStyle: 'short',
    timeZone: 'Europe/Moscow',
  }).format(new Date(value));
}

function BlacklistDetails({ entry }: { entry: BlacklistEntry }) {
  return (
    <div
      className="blacklist-details"
      aria-label={`Подробная информация о человеке ${entry.fullName}`}
    >
      <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
        <Descriptions.Item label="ФИО">{entry.fullName}</Descriptions.Item>
        <Descriptions.Item label="Телефон">
          {formatPhoneNumber(entry.phoneNumber) || 'Не указан'}
        </Descriptions.Item>
        <Descriptions.Item label="Дата добавления">
          {formatCreatedAt(entry.createdAt)}
        </Descriptions.Item>
        <Descriptions.Item label="Адрес">
          {entry.address ?? 'Не указан'}
        </Descriptions.Item>
        <Descriptions.Item label="Номер заказа">
          {entry.orderNumber ?? 'Не указан'}
        </Descriptions.Item>
        <Descriptions.Item label="Добавил">
          {entry.createdBy.name}
        </Descriptions.Item>
        <Descriptions.Item label="Причина">{entry.reason}</Descriptions.Item>
      </Descriptions>
    </div>
  );
}

export function BlacklistPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [filters, setFilters] = useState<FilterForm>({});
  const [open, setOpen] = useState(false);
  const [requestMode, setRequestMode] = useState(false);
  const [section, setSection] = useState('entries');
  const [requestVersion, setRequestVersion] = useState(0);
  const [mode, setMode] = useState<CreationMode>('customer');
  const [orderSearch, setOrderSearch] = useState('');
  const [debouncedOrderSearch, setDebouncedOrderSearch] = useState('');
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<BlacklistEntry>();
  const [editError, setEditError] = useState<string>();
  const [deleteTarget, setDeleteTarget] = useState<BlacklistEntry>();
  const [deleteError, setDeleteError] = useState<string>();
  const [form] = Form.useForm<EntryForm>();
  const [editForm] = Form.useForm<EditEntryForm>();
  const [filterForm] = Form.useForm<FilterForm>();
  const customerId = Form.useWatch('customerId', form);
  const queryClient = useQueryClient();
  const { data: user } = useGetIdentity<User>();
  const { message } = App.useApp();
  const canManage = user
    ? canAccess(user.role, 'blacklist', 'edit') &&
      canAccess(user.role, 'blacklist', 'delete')
    : false;
  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedOrderSearch(orderSearch.trim()),
      250,
    );
    return () => clearTimeout(timer);
  }, [orderSearch]);
  const search = toSearch(filters, page, pageSize);
  const query = useQuery({
    queryKey: queryKeys.blacklist.page(search),
    queryFn: () => api<BlacklistEntryList>(`/blacklist?${search}`),
  });
  const orderOptions = useQuery({
    queryKey: queryKeys.blacklist.orderOptions,
    queryFn: () => api<BlacklistOrderOptions>('/blacklist/order-options'),
  });
  const requestSummary = useQuery({
    queryKey: queryKeys.blacklist.requestSummary,
    queryFn: () => api<BlacklistRequestSummary>('/blacklist/requests/summary'),
  });
  const customerOrders = useQuery({
    queryKey: [
      'blacklist',
      'customer-orders',
      customerId,
      debouncedOrderSearch,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        page: '1',
        pageSize: '100',
        customerId: customerId!,
      });
      if (debouncedOrderSearch) params.set('number', debouncedOrderSearch);
      return api<OrderList>(`/orders?${params}`);
    },
    enabled: open && mode === 'customer' && Boolean(customerId),
    retry: false,
  });
  const create = useMutation({
    mutationFn: (values: CreateBlacklistEntry) =>
      api<BlacklistEntry>(requestMode ? '/blacklist/requests' : '/blacklist', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      setOpen(false);
      setMode('customer');
      setOrderSearch('');
      setError(undefined);
      form.resetFields();
      setPage(1);
      void queryClient.invalidateQueries({ queryKey: queryKeys.blacklist.all });
      if (requestMode) {
        setRequestVersion((value) => value + 1);
        setSection('requests');
      }
      void message.success(
        requestMode
          ? 'Заявка отправлена на рассмотрение администратору.'
          : 'Человек добавлен в чёрный список.',
      );
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });
  const update = useMutation({
    mutationFn: ({
      entry,
      values,
    }: {
      entry: BlacklistEntry;
      values: UpdateBlacklistEntry;
    }) =>
      api<BlacklistEntry>(`/blacklist/${encodeURIComponent(entry.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      setEditing(undefined);
      setEditError(undefined);
      editForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: queryKeys.blacklist.all });
      void message.success('Запись чёрного списка обновлена.');
    },
    onError: (mutationError: Error) => setEditError(mutationError.message),
  });
  const remove = useMutation({
    mutationFn: (entry: BlacklistEntry) =>
      api<void>(`/blacklist/${encodeURIComponent(entry.id)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setDeleteTarget(undefined);
      setDeleteError(undefined);
      if (page > 1 && query.data?.data.length === 1) setPage(page - 1);
      void queryClient.invalidateQueries({ queryKey: queryKeys.blacklist.all });
      void message.success('Запись удалена из чёрного списка.');
    },
    onError: (mutationError: Error) => setDeleteError(mutationError.message),
  });

  const submit = (values: EntryForm) => {
    setError(undefined);
    create.mutate(
      mode === 'customer'
        ? {
            customerId: values.customerId,
            orderId: values.orderId,
            reason: values.reason,
          }
        : {
            lastName: values.lastName,
            firstName: values.firstName,
            middleName: values.middleName,
            phoneNumber: values.phoneNumber,
            reason: values.reason,
          },
    );
  };

  return (
    <section className="blacklist-page" aria-labelledby="blacklist-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">ПРОВЕРКА КЛИЕНТОВ</span>
          <Typography.Title id="blacklist-title" level={1}>
            Чёрный список
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Люди, для которых создание новых заказов запрещено.
          </Typography.Paragraph>
        </div>
        <Space wrap>
          {user && canAccess(user.role, 'blacklist-requests', 'create') && (
            <Button
              type="primary"
              size="large"
              onClick={() => {
                setRequestMode(true);
                setOpen(true);
              }}
            >
              Подать заявку
            </Button>
          )}
          {user && canAccess(user.role, 'blacklist', 'create') && (
            <Button
              type="primary"
              size="large"
              onClick={() => {
                setRequestMode(false);
                setOpen(true);
              }}
            >
              Добавить в ЧС
            </Button>
          )}
        </Space>
      </div>

      <Tabs
        activeKey={section}
        onChange={setSection}
        items={[
          { key: 'entries', label: 'Чёрный список' },
          {
            key: 'requests',
            label: `Заявки${requestSummary.data ? ` (${requestSummary.data.pending})` : ''}`,
          },
        ]}
      />
      {requestSummary.isError && (
        <Alert
          className="form-alert"
          type="warning"
          showIcon
          message="Не удалось загрузить число заявок на рассмотрении."
          action={
            <Button onClick={() => void requestSummary.refetch()}>
              Повторить
            </Button>
          }
        />
      )}
      {section === 'requests' && <BlacklistRequests key={requestVersion} />}
      <div hidden={section !== 'entries'}>
        <Form<FilterForm>
          name="blacklist-filters"
          form={filterForm}
          layout="vertical"
          onFinish={(values) => {
            setFilters(values);
            setPage(1);
          }}
          requiredMark={false}
        >
          <FilterPanel
            activeCount={activeCount(filters)}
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
              <Form.Item label="Телефон" name="phone">
                <PhoneInput allowClear />
              </Form.Item>
              <Form.Item label="Номер заказа" name="orderNumber">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  loading={orderOptions.isFetching}
                  placeholder="Выберите заказ"
                  options={(orderOptions.data?.data ?? []).map((number) => ({
                    value: number,
                    label: number,
                  }))}
                  notFoundContent={
                    orderOptions.isError
                      ? 'Не удалось загрузить заказы'
                      : 'Заказы не найдены'
                  }
                />
              </Form.Item>
              <Form.Item label="Дата добавления" name="createdAt">
                <DatePicker.RangePicker
                  format="DD.MM.YYYY"
                  placeholder={['С', 'По']}
                />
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
            message="Не удалось загрузить чёрный список."
            description={query.error.message}
            action={
              <Button onClick={() => void query.refetch()}>Повторить</Button>
            }
          />
        )}
        <div className="table-card" aria-busy={query.isFetching}>
          <div className="table-caption">
            <Typography.Text strong>Все записи</Typography.Text>
            <Typography.Text type="secondary">
              Записей:{' '}
              {query.data && !query.isError
                ? new Intl.NumberFormat(UI_LOCALE).format(query.data.total)
                : '—'}
            </Typography.Text>
          </div>
          <Table<BlacklistEntry>
            rowKey="id"
            dataSource={query.isError ? [] : (query.data?.data ?? [])}
            loading={{
              spinning: query.isFetching,
              tip: 'Загрузка чёрного списка',
            }}
            scroll={{ x: canManage ? 1024 : 920 }}
            locale={{
              emptyText: query.isError
                ? 'Чёрный список недоступен'
                : 'В чёрном списке пока никого нет',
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
            expandable={{
              columnTitle: <span className="visually-hidden">Подробности</span>,
              columnWidth: 48,
              expandedRowRender: (entry) => <BlacklistDetails entry={entry} />,
              expandIcon: ({ expanded, onExpand, record }) => (
                <Tooltip
                  title={
                    expanded ? 'Скрыть подробности' : 'Показать подробности'
                  }
                >
                  <Button
                    type="text"
                    size="small"
                    className={`blacklist-expand-button${expanded ? ' blacklist-expand-button-open' : ''}`}
                    aria-label={`${expanded ? 'Скрыть' : 'Показать'} подробности о человеке ${record.fullName}`}
                    aria-expanded={expanded}
                    onClick={(event) => onExpand(record, event)}
                  >
                    <span aria-hidden="true">›</span>
                  </Button>
                </Tooltip>
              ),
            }}
          >
            <Table.Column<BlacklistEntry>
              title="ФИО"
              dataIndex="fullName"
              width={250}
            />
            <Table.Column<BlacklistEntry>
              title="Телефон"
              dataIndex="phoneNumber"
              width={170}
              render={(value: string | null) => formatPhoneNumber(value) || '—'}
            />
            <Table.Column<BlacklistEntry>
              title="Причина"
              dataIndex="reason"
              width={300}
            />
            <Table.Column<BlacklistEntry>
              title="Дата добавления"
              dataIndex="createdAt"
              width={150}
              render={(value: string) => formatCreatedAt(value)}
            />
            {canManage && (
              <Table.Column<BlacklistEntry>
                title="Действия"
                key="actions"
                fixed="right"
                width={104}
                render={(_, entry) => (
                  <Space>
                    <Tooltip title="Редактировать запись">
                      <Button
                        size="small"
                        icon={<ActionIcon action="edit" />}
                        aria-label={`Редактировать запись ${entry.fullName}`}
                        onClick={() => {
                          setEditError(undefined);
                          editForm.setFieldsValue({
                            lastName: entry.lastName,
                            firstName: entry.firstName,
                            middleName: entry.middleName,
                            phoneNumber: entry.phoneNumber,
                            reason: entry.reason,
                          });
                          setEditing(entry);
                        }}
                      />
                    </Tooltip>
                    <Tooltip title="Удалить запись">
                      <Button
                        danger
                        size="small"
                        icon={<ActionIcon action="delete" />}
                        aria-label={`Удалить запись ${entry.fullName}`}
                        onClick={() => {
                          setDeleteError(undefined);
                          setDeleteTarget(entry);
                        }}
                      />
                    </Tooltip>
                  </Space>
                )}
              />
            )}
          </Table>
        </div>
      </div>
      <Modal
        title={
          requestMode
            ? 'Заявка на добавление в чёрный список'
            : 'Добавить в чёрный список'
        }
        open={open}
        onCancel={() => {
          if (!create.isPending) {
            setOpen(false);
            setMode('customer');
            setOrderSearch('');
            setError(undefined);
            form.resetFields();
          }
        }}
        confirmLoading={create.isPending}
        okText={requestMode ? 'Отправить заявку' : 'Добавить в ЧС'}
        cancelText="Отмена"
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form<EntryForm>
          name="blacklist-create"
          form={form}
          layout="vertical"
          onFinish={submit}
          requiredMark={false}
        >
          {requestMode && (
            <Alert
              className="form-alert"
              type="info"
              showIcon
              message="Заявка не блокирует создание заказов. Клиент попадёт в чёрный список только после одобрения администратором."
            />
          )}
          <Tabs
            activeKey={mode}
            onChange={(nextMode) => {
              setMode(nextMode as CreationMode);
              setOrderSearch('');
              form.resetFields();
              setError(undefined);
            }}
            items={[
              { key: 'customer', label: 'Из клиентской базы' },
              { key: 'manual', label: 'Новый человек' },
            ]}
          />
          {mode === 'customer' ? (
            <>
              <Form.Item
                label="Клиент"
                name="customerId"
                rules={[{ required: true, message: 'Выберите клиента.' }]}
              >
                <CustomerSelect
                  enabled={open}
                  allowedTypes={['individual']}
                  allowCreate={false}
                  onChange={() => {
                    form.setFieldValue('orderId', undefined);
                    setOrderSearch('');
                  }}
                />
              </Form.Item>
              <Form.Item label="Номер заказа" name="orderId">
                <Select
                  allowClear
                  showSearch
                  filterOption={false}
                  onSearch={setOrderSearch}
                  placeholder={
                    customerId
                      ? 'Выберите или найдите заказ по номеру'
                      : 'Сначала выберите клиента'
                  }
                  disabled={!customerId || customerOrders.isError}
                  loading={customerOrders.isFetching}
                  options={(customerOrders.data?.data ?? []).map((order) => ({
                    value: order.id,
                    label: order.number,
                  }))}
                  notFoundContent={
                    orderSearch
                      ? 'Заказы с таким номером не найдены'
                      : 'У клиента нет заказов'
                  }
                />
              </Form.Item>
              {customerOrders.isError && (
                <Alert
                  className="form-alert"
                  type="warning"
                  showIcon
                  message="Не удалось загрузить заказы клиента."
                />
              )}
            </>
          ) : (
            <>
              <Form.Item
                label="Фамилия"
                name="lastName"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Введите фамилию.',
                  },
                ]}
              >
                <Input
                  maxLength={255}
                  autoComplete="family-name"
                  placeholder="Например, Иванов"
                />
              </Form.Item>
              <Form.Item
                label="Имя"
                name="firstName"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Введите имя.',
                  },
                ]}
              >
                <Input
                  maxLength={255}
                  autoComplete="given-name"
                  placeholder="Например, Иван"
                />
              </Form.Item>
              <Form.Item label="Отчество" name="middleName">
                <Input
                  maxLength={255}
                  autoComplete="additional-name"
                  placeholder="Например, Иванович"
                />
              </Form.Item>
              <Form.Item
                label="Телефон"
                name="phoneNumber"
                extra="Телефон нужен для автоматической проверки при создании заказа."
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Введите телефон.',
                  },
                  {
                    pattern: /^(?:\+7\d{10}|\+7 \(\d{3}\) \d{3}-\d{2}-\d{2})$/,
                    message: 'Введите российский номер телефона полностью.',
                  },
                ]}
              >
                <PhoneInput />
              </Form.Item>
            </>
          )}
          <Form.Item
            label="Причина"
            name="reason"
            rules={[
              { required: true, whitespace: true, message: 'Укажите причину.' },
            ]}
          >
            <Input.TextArea
              maxLength={4000}
              rows={4}
              showCount
              placeholder="Опишите причину добавления в чёрный список"
            />
          </Form.Item>
          {error && (
            <Alert
              className="form-alert"
              type="error"
              showIcon
              role="alert"
              message={error}
            />
          )}
        </Form>
      </Modal>

      <Modal
        title="Редактировать запись чёрного списка"
        open={!!editing}
        onCancel={() => {
          if (!update.isPending) {
            setEditing(undefined);
            setEditError(undefined);
            editForm.resetFields();
          }
        }}
        confirmLoading={update.isPending}
        okText="Сохранить"
        cancelText="Отмена"
        onOk={() => editForm.submit()}
        destroyOnHidden
      >
        <Form<EditEntryForm>
          name="blacklist-edit"
          form={editForm}
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => {
            if (!editing) return;
            setEditError(undefined);
            update.mutate({
              entry: editing,
              values: {
                lastName: values.lastName.trim(),
                firstName: values.firstName.trim(),
                middleName: values.middleName?.trim() || null,
                phoneNumber: values.phoneNumber?.trim() || null,
                reason: values.reason.trim(),
              },
            });
          }}
        >
          <Form.Item
            label="Фамилия"
            name="lastName"
            rules={[
              { required: true, whitespace: true, message: 'Введите фамилию.' },
            ]}
          >
            <Input maxLength={255} autoComplete="family-name" />
          </Form.Item>
          <Form.Item
            label="Имя"
            name="firstName"
            rules={[
              { required: true, whitespace: true, message: 'Введите имя.' },
            ]}
          >
            <Input maxLength={255} autoComplete="given-name" />
          </Form.Item>
          <Form.Item label="Отчество" name="middleName">
            <Input maxLength={255} autoComplete="additional-name" />
          </Form.Item>
          <Form.Item
            label="Телефон"
            name="phoneNumber"
            rules={[
              {
                pattern: /^(?:\+7\d{10}|\+7 \(\d{3}\) \d{3}-\d{2}-\d{2})$/,
                message: 'Введите российский номер телефона полностью.',
              },
            ]}
          >
            <PhoneInput allowClear />
          </Form.Item>
          <Form.Item
            label="Причина"
            name="reason"
            rules={[
              { required: true, whitespace: true, message: 'Укажите причину.' },
            ]}
          >
            <Input.TextArea maxLength={4000} rows={4} showCount />
          </Form.Item>
          {editError && (
            <Alert
              className="form-alert"
              type="error"
              showIcon
              role="alert"
              message={editError}
            />
          )}
        </Form>
      </Modal>

      <Modal
        title="Удалить запись из чёрного списка?"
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
              aria-label="Удалить запись"
              aria-busy={remove.isPending}
              onClick={() => {
                if (deleteTarget && !remove.isPending) {
                  setDeleteError(undefined);
                  remove.mutate(deleteTarget);
                }
              }}
            >
              Удалить запись
            </Button>
          </div>
        }
      >
        <Typography.Paragraph>
          «{deleteTarget?.fullName ?? ''}» будет удалён из чёрного списка, и
          создание новых заказов для него снова станет доступно, если нет другой
          блокирующей записи. Это действие нельзя отменить.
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
