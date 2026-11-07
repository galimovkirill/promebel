import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Divider, Select, Spin } from 'antd';
import { useEffect, useState, type AriaAttributes } from 'react';
import { api } from '../../api/client';
import type { Customer, CustomerList } from '../../api/types';
import { CustomerFormModal } from '../customers/customer-form-modal';
import { queryKeys } from '../../api/query-keys';
import { customerSelectLabel } from '../customers/customer-display';

export function CustomerSelect({
  id,
  enabled,
  value,
  onChange,
  initialCustomer,
  onCustomerChange,
  allowedTypes,
  allowCreate = true,
  ...accessibilityProps
}: {
  id?: string;
  enabled: boolean;
  value?: string | null;
  onChange?: (value?: string) => void;
  initialCustomer?: Customer | null;
  onCustomerChange?: (customer?: Customer) => void;
  allowedTypes?: Customer['type'][];
  allowCreate?: boolean;
} & Pick<
  AriaAttributes,
  'aria-required' | 'aria-invalid' | 'aria-describedby'
>) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Customer>();
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useQuery({
    queryKey: queryKeys.orderCustomers.search(debouncedSearch),
    queryFn: () =>
      api<CustomerList>(
        `/customers?${new URLSearchParams({ search: debouncedSearch })}`,
      ),
    enabled,
  });
  const customers = (query.data?.data ?? []).filter(
    (customer) => !allowedTypes || allowedTypes.includes(customer.type),
  );
  const options = customers.map((customer) => ({
    value: customer.id,
    label: customerSelectLabel(customer),
  }));
  const selectedCustomer = [selected, initialCustomer, ...customers].find(
    (customer) => customer?.id === value,
  );
  return (
    <>
      <Select
        {...accessibilityProps}
        id={id}
        aria-label="Покупатель"
        value={value ?? undefined}
        open={dropdownOpen}
        onOpenChange={setDropdownOpen}
        showSearch
        filterOption={false}
        onSearch={setSearch}
        searchValue={search}
        loading={query.isFetching}
        allowClear={{
          clearIcon: <span aria-label="Снять выбор покупателя">×</span>,
        }}
        placeholder="Выберите покупателя"
        options={options}
        labelRender={({ label }) =>
          selectedCustomer ? customerSelectLabel(selectedCustomer) : label
        }
        onChange={(id?: string) => {
          setSelected(
            customers.find((customer) => customer.id === id) ??
              (selected?.id === id ? selected : undefined),
          );
          setSearch('');
          onChange?.(id);
          onCustomerChange?.(
            customers.find((customer) => customer.id === id) ??
              (selected?.id === id ? selected : undefined),
          );
        }}
        notFoundContent={
          query.isFetching ? (
            <Spin size="small" aria-label="Загрузка покупателей" />
          ) : query.isError ? (
            'Не удалось загрузить покупателей'
          ) : (
            'Покупатели не найдены'
          )
        }
        popupRender={
          allowCreate
            ? (menu) => (
                <>
                  {menu}
                  <Divider style={{ margin: '8px 0' }} />
                  <Button
                    type="link"
                    block
                    onClick={() => {
                      setDropdownOpen(false);
                      setCreating(true);
                    }}
                  >
                    Создать покупателя
                  </Button>
                </>
              )
            : undefined
        }
      />
      {query.isError && (
        <Alert
          className="assignee-alert"
          type="error"
          role="alert"
          message="Не удалось загрузить покупателей."
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              Повторить
            </Button>
          }
        />
      )}
      {allowCreate && (
        <CustomerFormModal
          open={creating}
          onCancel={() => setCreating(false)}
          onSaved={(customer) => {
            setSelected(customer);
            onChange?.(customer.id);
            onCustomerChange?.(customer);
            setSearch('');
            setCreating(false);
          }}
        />
      )}
    </>
  );
}
