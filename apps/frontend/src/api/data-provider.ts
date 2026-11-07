import type { BaseRecord, DataProvider } from '@refinedev/core';
import { api } from './client';
import type {
  User,
  UserList,
  Order,
  OrderList,
  Showroom,
  ShowroomList,
} from './types';

function supportedResource(resource: string) {
  if (!['users', 'orders', 'showrooms'].includes(resource))
    throw new Error('Этот раздел пока недоступен.');
}

const unsupported = async (): Promise<never> => {
  throw new Error('Эта операция пока недоступна.');
};

export const dataProvider: DataProvider = {
  getApiUrl: () => '/api/v1',
  getList: async <T extends BaseRecord>({
    resource,
    pagination,
    filters,
  }: Parameters<DataProvider['getList']>[0]) => {
    supportedResource(resource);
    const query = new URLSearchParams({
      page: String(pagination?.currentPage ?? 1),
      pageSize: String(pagination?.pageSize ?? 25),
    });
    if (resource === 'users') {
      for (const filter of filters ?? []) {
        if (
          'field' in filter &&
          ['fullName', 'email', 'role'].includes(filter.field) &&
          filter.value != null &&
          filter.value !== ''
        ) {
          query.set(filter.field, String(filter.value));
        }
      }
    }
    if (resource === 'orders') {
      for (const filter of filters ?? []) {
        if (!('field' in filter) || filter.value == null || filter.value === '')
          continue;
        const parameter = {
          number: 'number',
          customerId: 'customerId',
          showroomId: 'showroomId',
          createdById: 'createdById',
          hasInstallment: 'hasInstallment',
          orderDateFrom: 'orderDateFrom',
          orderDateTo: 'orderDateTo',
          deliveryDateFrom: 'deliveryDateFrom',
          deliveryDateTo: 'deliveryDateTo',
          installmentPaymentDateFrom: 'installmentPaymentDateFrom',
          installmentPaymentDateTo: 'installmentPaymentDateTo',
        }[filter.field];
        if (parameter) query.set(parameter, String(filter.value));
      }
    }
    const result = await api<UserList | OrderList | ShowroomList>(
      `/${resource}?${query}`,
    );
    return { data: result.data as unknown as T[], total: result.total };
  },
  create: async <T extends BaseRecord>({
    resource,
    variables,
  }: Parameters<DataProvider['create']>[0]) => {
    supportedResource(resource);
    const record = await api<User | Order | Showroom>(`/${resource}`, {
      method: 'POST',
      body: JSON.stringify(variables),
    });
    return { data: record as unknown as T };
  },
  getOne: async <T extends BaseRecord>({
    resource,
    id,
  }: Parameters<DataProvider['getOne']>[0]) => {
    if (resource !== 'orders') return unsupported();
    return { data: await api<T>(`/orders/${encodeURIComponent(String(id))}`) };
  },
  update: async <T extends BaseRecord>({
    resource,
    id,
    variables,
  }: Parameters<DataProvider['update']>[0]) => {
    if (!['orders', 'showrooms', 'users'].includes(resource))
      return unsupported();
    return {
      data: await api<T>(`/${resource}/${encodeURIComponent(String(id))}`, {
        method: 'PATCH',
        body: JSON.stringify(variables),
      }),
    };
  },
  deleteOne: async <T extends BaseRecord>({
    resource,
    id,
  }: Parameters<DataProvider['deleteOne']>[0]) => {
    if (!['orders', 'users'].includes(resource)) return unsupported();
    await api<void>(`/${resource}/${encodeURIComponent(String(id))}`, {
      method: 'DELETE',
    });
    return { data: { id } as T };
  },
};
