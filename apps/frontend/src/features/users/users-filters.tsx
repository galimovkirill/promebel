import type { CrudFilter } from '@refinedev/core';
import { Form, Input, Select } from 'antd';
import { useEffect } from 'react';
import { ROLE_LABELS } from '../../api/types';
import type { Role } from '../../api/types';
import { FilterPanel } from '../../components/filter-panel';

type UserFilterForm = {
  fullName?: string;
  email?: string;
  role?: Role;
};

function formValues(filters: CrudFilter[]): UserFilterForm {
  const value = (field: string) => {
    const filter = filters.find(
      (item) => 'field' in item && item.field === field,
    );
    return filter && 'field' in filter ? String(filter.value) : undefined;
  };
  return {
    fullName: value('fullName'),
    email: value('email'),
    role: value('role') as Role | undefined,
  };
}

export function UsersFilters({
  filters,
  loading,
  onChange,
}: {
  filters: CrudFilter[];
  loading: boolean;
  onChange: (filters: CrudFilter[]) => void;
}) {
  const [form] = Form.useForm<UserFilterForm>();
  const applied = formValues(filters);
  useEffect(() => {
    form.setFieldsValue(formValues(filters));
  }, [filters, form]);

  return (
    <Form<UserFilterForm>
      name="users-filters"
      form={form}
      layout="vertical"
      initialValues={applied}
      requiredMark={false}
      onFinish={(values) => {
        const next: CrudFilter[] = [];
        for (const field of ['fullName', 'email', 'role'] as const) {
          const value = values[field]?.trim();
          if (value)
            next.push({
              field,
              operator: field === 'role' ? 'eq' : 'contains',
              value,
            });
        }
        onChange(next);
      }}
    >
      <FilterPanel
        activeCount={Object.values(applied).filter(Boolean).length}
        loading={loading}
        onReset={() => {
          form.setFieldsValue({
            fullName: undefined,
            email: undefined,
            role: undefined,
          });
          onChange([]);
        }}
      >
        <div className="filter-panel-grid users-filter-grid">
          <Form.Item label="ФИО" name="fullName">
            <Input
              allowClear
              maxLength={767}
              placeholder="Введите ФИО"
              autoComplete="off"
            />
          </Form.Item>
          <Form.Item label="Электронная почта" name="email">
            <Input
              allowClear
              maxLength={254}
              placeholder="Введите электронную почту"
              autoComplete="off"
            />
          </Form.Item>
          <Form.Item label="Роль" name="role">
            <Select
              allowClear
              placeholder="Все роли"
              options={Object.entries(ROLE_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
        </div>
      </FilterPanel>
    </Form>
  );
}
