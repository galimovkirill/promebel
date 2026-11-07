import type { CrudFilter } from '@refinedev/core';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, DatePicker, Form, Input, Select, Tooltip } from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useEffect } from 'react';
import { api } from '../../api/client';
import { queryKeys } from '../../api/query-keys';
import type { OrderFilterOptions } from '../../api/types';
import { FilterPanel } from '../../components/filter-panel';

type OrderFilterForm = {
  number?: string;
  customerId?: string;
  showroomId?: string;
  createdById?: string;
  hasInstallment?: 'true' | 'false';
  orderDate?: [Dayjs, Dayjs];
  deliveryDate?: [Dayjs, Dayjs];
  installmentPaymentDate?: [Dayjs, Dayjs];
};

function filterValue(filters: CrudFilter[], field: string) {
  const filter = filters.find(
    (candidate) => 'field' in candidate && candidate.field === field,
  );
  return filter && 'field' in filter ? String(filter.value) : undefined;
}

function formValues(filters: CrudFilter[]): OrderFilterForm {
  const deliveryDateFrom = filterValue(filters, 'deliveryDateFrom');
  const deliveryDateTo = filterValue(filters, 'deliveryDateTo');
  const orderDateFrom = filterValue(filters, 'orderDateFrom');
  const orderDateTo = filterValue(filters, 'orderDateTo');
  const installmentPaymentDateFrom = filterValue(
    filters,
    'installmentPaymentDateFrom',
  );
  const installmentPaymentDateTo = filterValue(
    filters,
    'installmentPaymentDateTo',
  );
  return {
    number: filterValue(filters, 'number'),
    customerId: filterValue(filters, 'customerId'),
    showroomId: filterValue(filters, 'showroomId'),
    createdById: filterValue(filters, 'createdById'),
    hasInstallment: filterValue(filters, 'hasInstallment') as
      'true' | 'false' | undefined,
    deliveryDate:
      deliveryDateFrom && deliveryDateTo
        ? [dayjs(deliveryDateFrom), dayjs(deliveryDateTo)]
        : undefined,
    orderDate:
      orderDateFrom && orderDateTo
        ? [dayjs(orderDateFrom), dayjs(orderDateTo)]
        : undefined,
    installmentPaymentDate:
      installmentPaymentDateFrom && installmentPaymentDateTo
        ? [dayjs(installmentPaymentDateFrom), dayjs(installmentPaymentDateTo)]
        : undefined,
  };
}

function activeFilterCount(filters: CrudFilter[]) {
  const fields = new Set(
    filters.flatMap((filter) => ('field' in filter ? [filter.field] : [])),
  );
  return (
    [
      'number',
      'customerId',
      'showroomId',
      'createdById',
      'hasInstallment',
    ].filter((field) => fields.has(field)).length +
    (fields.has('deliveryDateFrom') || fields.has('deliveryDateTo') ? 1 : 0) +
    (fields.has('orderDateFrom') || fields.has('orderDateTo') ? 1 : 0) +
    (fields.has('installmentPaymentDateFrom') ||
    fields.has('installmentPaymentDateTo')
      ? 1
      : 0)
  );
}

export function OrdersFilters({
  filters,
  loading,
  onChange,
}: {
  filters: CrudFilter[];
  loading: boolean;
  onChange: (filters: CrudFilter[]) => void;
}) {
  const [form] = Form.useForm<OrderFilterForm>();
  const options = useQuery({
    queryKey: queryKeys.orderFilterOptions,
    queryFn: () => api<OrderFilterOptions>('/orders/filter-options'),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    form.setFieldsValue(formValues(filters));
  }, [filters, form]);

  const submit = (values: OrderFilterForm) => {
    const next: CrudFilter[] = [];
    const number = values.number?.trim();
    if (number)
      next.push({ field: 'number', operator: 'contains', value: number });
    if (values.customerId)
      next.push({
        field: 'customerId',
        operator: 'eq',
        value: values.customerId,
      });
    if (values.showroomId)
      next.push({
        field: 'showroomId',
        operator: 'eq',
        value: values.showroomId,
      });
    if (values.createdById)
      next.push({
        field: 'createdById',
        operator: 'eq',
        value: values.createdById,
      });
    if (values.hasInstallment !== undefined)
      next.push({
        field: 'hasInstallment',
        operator: 'eq',
        value: values.hasInstallment,
      });
    if (values.deliveryDate) {
      next.push({
        field: 'deliveryDateFrom',
        operator: 'gte',
        value: values.deliveryDate[0].format('YYYY-MM-DD'),
      });
      next.push({
        field: 'deliveryDateTo',
        operator: 'lte',
        value: values.deliveryDate[1].format('YYYY-MM-DD'),
      });
    }
    if (values.orderDate) {
      next.push({
        field: 'orderDateFrom',
        operator: 'gte',
        value: values.orderDate[0].format('YYYY-MM-DD'),
      });
      next.push({
        field: 'orderDateTo',
        operator: 'lte',
        value: values.orderDate[1].format('YYYY-MM-DD'),
      });
    }
    if (values.installmentPaymentDate) {
      next.push({
        field: 'installmentPaymentDateFrom',
        operator: 'gte',
        value: values.installmentPaymentDate[0].format('YYYY-MM-DD'),
      });
      next.push({
        field: 'installmentPaymentDateTo',
        operator: 'lte',
        value: values.installmentPaymentDate[1].format('YYYY-MM-DD'),
      });
    }
    onChange(next);
  };

  const reset = () => {
    form.setFieldsValue({
      number: undefined,
      customerId: undefined,
      showroomId: undefined,
      createdById: undefined,
      hasInstallment: undefined,
      orderDate: undefined,
      deliveryDate: undefined,
      installmentPaymentDate: undefined,
    });
    onChange([]);
  };

  return (
    <Form<OrderFilterForm>
      form={form}
      layout="vertical"
      initialValues={formValues(filters)}
      onFinish={submit}
      requiredMark={false}
    >
      <FilterPanel
        activeCount={activeFilterCount(filters)}
        onReset={reset}
        loading={loading}
      >
        {options.isError && (
          <Alert
            className="filter-panel-alert"
            type="warning"
            showIcon
            message="Не удалось загрузить покупателей, салоны и создателей. Поиск по номеру и дате доступен."
            action={
              <Button onClick={() => void options.refetch()}>Повторить</Button>
            }
          />
        )}
        <div className="filter-panel-grid">
          <Form.Item label="Базовый номер договора" name="number">
            <Input
              allowClear
              maxLength={255}
              placeholder="Введите номер"
              autoComplete="off"
            />
          </Form.Item>
          <Form.Item label="Покупатель" name="customerId">
            <Select
              allowClear
              showSearch
              loading={options.isLoading}
              disabled={options.isError}
              placeholder="Все покупатели"
              optionFilterProp="label"
              options={(options.data?.customers ?? []).map((customer) => ({
                value: customer.id,
                label: customer.name,
              }))}
            />
          </Form.Item>
          <Form.Item label="Салон" name="showroomId">
            <Select
              allowClear
              showSearch
              loading={options.isLoading}
              disabled={options.isError}
              placeholder="Все салоны"
              optionFilterProp="label"
              options={(options.data?.showrooms ?? []).map((showroom) => ({
                value: showroom.id,
                label: `${showroom.name} (${showroom.code})${showroom.isActive ? '' : ' — в архиве'}`,
              }))}
            />
          </Form.Item>
          <Form.Item label="Создатель" name="createdById">
            <Select
              allowClear
              showSearch
              loading={options.isLoading}
              disabled={options.isError}
              placeholder="Все сотрудники"
              optionFilterProp="label"
              options={(options.data?.creators ?? []).map((creator) => ({
                value: creator.id,
                label: creator.name,
              }))}
            />
          </Form.Item>
          <Form.Item label="Рассрочка" name="hasInstallment">
            <Select
              allowClear
              placeholder="Все заказы"
              options={[
                { value: 'true', label: 'С рассрочкой' },
                { value: 'false', label: 'Без рассрочки' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Дата оформления" name="orderDate">
            <DatePicker.RangePicker
              allowClear
              format="DD.MM.YYYY"
              placeholder={['С', 'По']}
              aria-label="Диапазон дат оформления"
            />
          </Form.Item>
          <Form.Item
            label={
              <span className="filter-label-with-tooltip">
                Дата доставки
                <Tooltip
                  trigger={['hover', 'focus']}
                  title="Показывает заказы, диапазон доставки которых пересекается с выбранным периодом, включая граничные даты."
                >
                  <button
                    type="button"
                    className="filter-label-tooltip-icon"
                    aria-label="Описание фильтра даты доставки"
                  >
                    i
                  </button>
                </Tooltip>
              </span>
            }
            name="deliveryDate"
          >
            <DatePicker.RangePicker
              allowClear={{
                clearIcon: (
                  <span aria-label="Очистить фильтр даты доставки">×</span>
                ),
              }}
              format="DD.MM.YYYY"
              placeholder={['От', 'До']}
              aria-label="Диапазон дат доставки"
            />
          </Form.Item>
          <Form.Item
            label={
              <span className="filter-label-with-tooltip">
                Дата предстоящего платежа
                <Tooltip
                  trigger={['hover', 'focus']}
                  styles={{
                    root: {
                      width: 320,
                      maxWidth: 'calc(100vw - 32px)',
                    },
                  }}
                  title={
                    <div className="installment-payment-date-tooltip">
                      <p>
                        Отображает в таблице заказы, у которых есть неоплаченные
                        платежи в эти даты.
                      </p>
                      <p>
                        <strong>Только для заказов в рассрочку.</strong>
                      </p>
                    </div>
                  }
                >
                  <button
                    type="button"
                    className="filter-label-tooltip-icon"
                    aria-label="Описание фильтра даты предстоящего платежа"
                  >
                    i
                  </button>
                </Tooltip>
              </span>
            }
            name="installmentPaymentDate"
          >
            <DatePicker.RangePicker
              allowClear
              format="DD.MM.YYYY"
              placeholder={['С', 'По']}
              aria-label="Диапазон дат предстоящего платежа"
            />
          </Form.Item>
        </div>
      </FilterPanel>
    </Form>
  );
}
