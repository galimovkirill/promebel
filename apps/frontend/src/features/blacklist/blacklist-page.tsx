import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  CreateBlacklistEntry,
  OrderList,
} from '../../api/types';
import { FilterPanel } from '../../components/filter-panel';
import { formatPhoneNumber, PhoneInput } from '../../components/phone-input';
import {
  PAGE_SIZE_OPTIONS,
  russianPaginationItemRender,
} from '../../components/table-pagination';
import { UI_LOCALE } from '../../config/locale';
import { CustomerSelect } from '../orders/customer-select';

type CreationMode = 'customer' | 'manual';
type EntryForm = CreateBlacklistEntry;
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
  const [mode, setMode] = useState<CreationMode>('customer');
  const [orderSearch, setOrderSearch] = useState('');
  const [debouncedOrderSearch, setDebouncedOrderSearch] = useState('');
  const [error, setError] = useState<string>();
  const [form] = Form.useForm<EntryForm>();
  const [filterForm] = Form.useForm<FilterForm>();
  const customerId = Form.useWatch('customerId', form);
  const queryClient = useQueryClient();
  const { message } = App.useApp();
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
      api<BlacklistEntry>('/blacklist', {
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
      void message.success('Человек добавлен в чёрный список.');
    },
    onError: (mutationError: Error) => setError(mutationError.message),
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
        <Button type="primary" size="large" onClick={() => setOpen(true)}>
          Добавить в ЧС
        </Button>
      </div>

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
          scroll={{ x: 920 }}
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
                title={expanded ? 'Скрыть подробности' : 'Показать подробности'}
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
        </Table>
      </div>

      <Modal
        title="Добавить в чёрный список"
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
        okText="Добавить в ЧС"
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
    </section>
  );
}
