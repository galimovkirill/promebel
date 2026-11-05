import { test as base, expect } from '@playwright/test';
import type {
  ContractPayment,
  BlacklistEntry,
  BlacklistRequest,
  Customer,
  FactorySettings,
  Order,
  OrderAttachment,
  MyStatistics,
  Role,
  Showroom,
  User,
} from '../../apps/frontend/src/api/types';

type Failure = { status: number; message: string } | 'network';

const canonicalPhone = (value: string | null | undefined) => {
  if (!value) return null;
  const digits = value.replace(/\D/g, '');
  return `+7${digits.slice(-10)}`;
};

export const fixtureCustomer: Customer = {
  id: 'fixture-customer',
  type: 'individual',
  firstName: 'Анна',
  lastName: 'Иванова',
  middleName: 'Сергеевна',
  phoneNumber: '+79991234567',
  email: null,
  passportNumber: null,
  passportIssuedBy: null,
  legalName: null,
  inn: null,
  kpp: null,
  ogrn: null,
  bik: null,
  settlementAccount: null,
  bankName: null,
  directorName: null,
  canChangeType: false,
  version: 0,
  updatedAt: '2026-10-09T00:00:00.000Z',
};
export const fixtureShowroom: Showroom = {
  id: '10000000-0000-4000-8000-000000000001',
  code: 'MSK-01',
  name: 'Салон на Ленинском',
  address: 'Москва, Ленинский проспект, 1',
  phoneNumber: '+74950000000',
  paymentUrl: 'https://example.test/pay/msk-01',
  isActive: true,
  version: 0,
  createdAt: '2026-10-20T00:00:00.000Z',
  updatedAt: '2026-10-20T00:00:00.000Z',
};
export const fixtureOrder: Order = {
  address: null,
  floor: null,
  elevator: null,
  customer: fixtureCustomer,
  showroom: fixtureShowroom,
  createdBy: {
    id: '1',
    name: 'Администратор Алексей',
    role: 'admin',
  },
  id: 'fixture-order',
  number: 'НШ2801',
  version: 0,
  hasFurniture: true,
  contractNumber: 'НШ2801/Р',
  hasInstallment: true,
  installmentPeriod: 4,
  installmentSum: '62500.25',
  installmentMonthlyPayment: '15625.06',
  installmentFirstPaymentDate: '2026-11-09',
  productCost: '125000.50',
  prepayment: '62500.25',
  deliveryCost: '1250.99',
  assemblyCost: '5000.25',
  servicesCost: '6251.24',
  createdAt: '2026-10-09T00:00:00.000Z',
  updatedAt: '2026-10-09T00:00:00.000Z',
  orderDate: '2026-10-09',
  productionDays: 25,
  liftingCost: '0.00',
  totalCost: '131251.74',
  paidAmount: '0.00',
  balance: '131251.74',
  contracts: [
    {
      id: 'fixture-furniture-contract',
      kind: 'furniture',
      sequence: 1,
      number: 'НШ2801/Р',
      contractDate: '2026-10-09',
      totalAmount: '125000.50',
      requiredPrepayment: '62500.25',
      paymentScheme: 'installment',
      issuedAt: null,
      mandatoryIssuedAt: null,
      latestDocument: null,
      latestMandatoryDocument: null,
      paidAmount: '0.00',
      balance: '125000.50',
      mattressDetails: null,
      serviceLines: [],
      installmentPlan: {
        period: 4,
        financedAmount: '62500.25',
        monthlyPayment: '15625.06',
        isLocked: false,
        firstPaymentDate: '2026-11-09',
        schedule: [
          {
            id: '20000000-0000-4000-8000-000000000001',
            sequence: 1,
            dueDate: '2026-11-09',
            amount: '15625.06',
            paidAmount: '0.00',
            balance: '15625.06',
            lastPaymentAt: null,
            status: 'upcoming',
          },
          {
            id: '20000000-0000-4000-8000-000000000002',
            sequence: 2,
            dueDate: '2026-12-09',
            amount: '15625.06',
            paidAmount: '0.00',
            balance: '15625.06',
            lastPaymentAt: null,
            status: 'upcoming',
          },
          {
            id: '20000000-0000-4000-8000-000000000003',
            sequence: 3,
            dueDate: '2027-01-09',
            amount: '15625.06',
            paidAmount: '0.00',
            balance: '15625.06',
            lastPaymentAt: null,
            status: 'upcoming',
          },
          {
            id: '20000000-0000-4000-8000-000000000004',
            sequence: 4,
            dueDate: '2027-02-09',
            amount: '15625.07',
            paidAmount: '0.00',
            balance: '15625.07',
            lastPaymentAt: null,
            status: 'upcoming',
          },
        ],
      },
    },
    {
      id: 'fixture-services-contract',
      kind: 'services',
      sequence: 1,
      number: 'НШ2801/У',
      contractDate: '2026-10-09',
      totalAmount: '6251.24',
      requiredPrepayment: '0.00',
      paymentScheme: 'regular',
      issuedAt: null,
      mandatoryIssuedAt: null,
      latestDocument: null,
      latestMandatoryDocument: null,
      paidAmount: '0.00',
      balance: '6251.24',
      mattressDetails: null,
      serviceLines: [
        {
          id: 'fixture-delivery-line',
          kind: 'delivery',
          description: null,
          quantity: 1,
          unitPrice: '1250.99',
          lineTotal: '1250.99',
        },
        {
          id: 'fixture-assembly-line',
          kind: 'assembly',
          description: null,
          quantity: 1,
          unitPrice: '5000.25',
          lineTotal: '5000.25',
        },
        {
          id: 'fixture-lifting-line',
          kind: 'lifting',
          description: null,
          quantity: 1,
          unitPrice: '0.00',
          lineTotal: '0.00',
        },
      ],
      installmentPlan: null,
    },
  ],
};

export class MockCrm {
  role: Role = 'admin';
  identity: Pick<User, 'name' | 'firstName' | 'lastName' | 'middleName'> = {
    name: 'Тестовый сотрудник',
    firstName: 'Сотрудник',
    lastName: 'Тестовый',
    middleName: null,
  };
  settings: FactorySettings = {
    sellerLegalName: 'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»',
    sellerDirectorName: 'ФИО РУКОВОДИТЕЛЯ',
    prepaymentPercent: '70.00',
    installmentPrepaymentPercent: '50.00',
    assemblyPercent: null,
    liftingPercent: '1.00',
    installmentMaxValue: '0.00',
    version: 0,
    updatedAt: '2026-10-10T00:00:00.000Z',
  };
  settingsReads = 0;
  identityReads = 0;
  orderReads = 0;
  orderQueries: string[] = [];
  statisticsQueries: string[] = [];
  statistics: MyStatistics = {
    period: { dateFrom: '2026-10-01', dateTo: '2026-10-31' },
    summary: {
      orderCount: 3,
      salesAmount: '356251.74',
      averageOrderAmount: '118750.58',
      productAmount: '340000.50',
      serviceAmount: '16251.24',
    },
    daily: Array.from({ length: 31 }, (_, index) => {
      const date = `2026-10-${String(index + 1).padStart(2, '0')}`;
      if (date === '2026-10-09')
        return { date, orderCount: 1, salesAmount: '131251.74' };
      if (date === '2026-10-18')
        return { date, orderCount: 2, salesAmount: '225000.00' };
      return { date, orderCount: 0, salesAmount: '0.00' };
    }),
  };
  users: User[] = [];
  orders: Order[] = [structuredClone(fixtureOrder)];
  customers: Customer[] = [structuredClone(fixtureCustomer)];
  blacklistRequests: BlacklistRequest[] = [];
  blacklist: BlacklistEntry[] = [
    {
      id: '30000000-0000-4000-8000-000000000001',
      customerId: null,
      fullName: 'Сидоров Николай Павлович',
      lastName: 'Сидоров',
      firstName: 'Николай',
      middleName: 'Павлович',
      phoneNumber: '+79995554433',
      address: 'Москва, ул. Примерная, д. 10',
      orderNumber: 'НШ2801',
      reason: 'Попытка мошенничества',
      createdBy: { id: '1', name: 'Тестовый сотрудник' },
      createdAt: '2026-10-20T12:00:00.000Z',
    },
  ];
  showrooms: Showroom[] = [structuredClone(fixtureShowroom)];
  payments = new Map<string, ContractPayment[]>();
  attachments = new Map<string, OrderAttachment[]>();
  customerSearches: string[] = [];
  failures = new Map<string, Failure>();
  unexpected: string[] = [];
  mutations: {
    method: string;
    path: string;
    body: Record<string, unknown> | null;
  }[] = [];
  allowMutations = false;

  fail(method: string, path: string, failure: Failure) {
    this.failures.set(`${method} ${path}`, failure);
  }
  recover(method: string, path: string) {
    this.failures.delete(`${method} ${path}`);
  }
}

export const test = base.extend<{ api: MockCrm }>({
  api: [
    async ({ page }, use) => {
      const api = new MockCrm();
      const errors: string[] = [];
      await page.addInitScript(() => {
        if (
          sessionStorage.getItem('promebel:test:enable-onboarding') === 'true'
        )
          return;
        localStorage.setItem(
          'promebel:onboarding:main:1:1',
          JSON.stringify({ version: 1, status: 'completed' }),
        );
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const request = route.request();
          const { pathname: path, searchParams } = new URL(request.url());
          const method = request.method();
          const failure = api.failures.get(`${method} ${path}`);
          if (failure === 'network') return route.abort();
          if (failure)
            return route.fulfill({
              status: failure.status,
              json: { message: failure.message },
            });
          const user: User = {
            id: '1',
            ...api.identity,
            email: 'employee@example.test',
            role: api.role,
            createdAt: fixtureOrder.createdAt,
          };
          if (method === 'GET') {
            const attachmentContentMatch = path.match(
              /^\/api\/v1\/orders\/([^/]+)\/attachments\/([^/]+)\/content$/,
            );
            if (attachmentContentMatch) {
              const attachment = (
                api.attachments.get(attachmentContentMatch[1]) ?? []
              ).find((item) => item.id === attachmentContentMatch[2]);
              if (!attachment)
                return route.fulfill({
                  status: 404,
                  json: { message: 'Attachment not found.' },
                });
              return route.fulfill({
                status: 200,
                contentType: attachment.mediaType ?? 'application/octet-stream',
                headers: {
                  'Content-Disposition': `attachment; filename="${attachment.originalName}"`,
                },
                body: 'fixture attachment',
              });
            }
            const attachmentListMatch = path.match(
              /^\/api\/v1\/orders\/([^/]+)\/attachments$/,
            );
            if (attachmentListMatch) {
              return route.fulfill({
                json: api.attachments.get(attachmentListMatch[1]) ?? [],
              });
            }
            if (path === '/api/v1/factory-settings/assembly-percent') {
              return route.fulfill({
                json: { assemblyPercent: api.settings.assemblyPercent },
              });
            }
            if (path === '/api/v1/factory-settings/lifting-percent') {
              return route.fulfill({
                json: { liftingPercent: api.settings.liftingPercent },
              });
            }
            if (path === '/api/v1/factory-settings') {
              api.settingsReads++;
              return route.fulfill({ json: api.settings });
            }
            if (path === '/api/v1/users') {
              if (api.role !== 'admin')
                return route.fulfill({
                  status: 403,
                  json: { message: 'Forbidden' },
                });
              const page = Number(searchParams.get('page') ?? 1);
              const pageSize = Number(searchParams.get('pageSize') ?? 25);
              const fullName = searchParams
                .get('fullName')
                ?.trim()
                .toLocaleLowerCase('ru-RU');
              const email = searchParams
                .get('email')
                ?.trim()
                .toLocaleLowerCase('ru-RU');
              const role = searchParams.get('role');
              for (const key of searchParams.keys()) {
                if (
                  !['page', 'pageSize', 'fullName', 'email', 'role'].includes(
                    key,
                  )
                )
                  api.unexpected.push(`Unexpected users parameter: ${key}`);
              }
              const users = api.users.filter((user) => {
                const names = [
                  user.lastName,
                  user.firstName,
                  user.middleName,
                ].map((name) => name?.toLocaleLowerCase('ru-RU') ?? '');
                return (
                  (!fullName ||
                    fullName
                      .split(/\s+/)
                      .every((part) =>
                        names.some((name) => name.includes(part)),
                      )) &&
                  (!email ||
                    user.email.toLocaleLowerCase('ru-RU').includes(email)) &&
                  (!role || user.role === role)
                );
              });
              return route.fulfill({
                json: {
                  data: users.slice((page - 1) * pageSize, page * pageSize),
                  total: users.length,
                  page,
                  pageSize,
                },
              });
            }
            if (/^\/api\/v1\/showrooms\/[^/]+$/.test(path)) {
              const showroom = api.showrooms.find(
                (item) => item.id === path.split('/').at(-1),
              );
              return route.fulfill({
                status: showroom ? 200 : 404,
                json: showroom ?? { message: 'Салон не найден.' },
              });
            }
            if (path === '/api/v1/showrooms') {
              const page = Number(searchParams.get('page') ?? 1);
              const pageSize = Number(searchParams.get('pageSize') ?? 25);
              return route.fulfill({
                json: {
                  data: api.showrooms.slice(
                    (page - 1) * pageSize,
                    page * pageSize,
                  ),
                  total: api.showrooms.length,
                  page,
                  pageSize,
                },
              });
            }
            if (path === '/api/v1/payment-recipients') {
              const recipients = [user, ...api.users]
                .filter((candidate) =>
                  ['admin', 'designer'].includes(candidate.role),
                )
                .filter(
                  (candidate, index, all) =>
                    all.findIndex((item) => item.id === candidate.id) === index,
                )
                .map(({ id, name, role }) => ({ id, name, role }));
              return route.fulfill({ json: { data: recipients } });
            }
            if (path === '/api/v1/customers') {
              const search = searchParams.get('search') ?? '';
              api.customerSearches.push(search);
              return route.fulfill({
                json: {
                  data: api.customers.filter((customer) =>
                    [
                      customer.lastName,
                      customer.firstName,
                      customer.middleName,
                      customer.phoneNumber,
                      customer.email,
                      customer.legalName,
                      customer.inn,
                      customer.kpp,
                      customer.ogrn,
                      customer.bik,
                      customer.settlementAccount,
                      customer.bankName,
                      customer.directorName,
                    ]
                      .join(' ')
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  ),
                },
              });
            }
            if (path === '/api/v1/customers/page') {
              const page = Number(searchParams.get('page') ?? 1);
              const pageSize = Number(searchParams.get('pageSize') ?? 25);
              const filterKeys = [
                'fullName',
                'type',
                'phone',
                'passportNumber',
                'inn',
                'kpp',
                'page',
                'pageSize',
              ];
              for (const key of searchParams.keys()) {
                if (!filterKeys.includes(key))
                  throw new Error(`Unexpected customer page filter: ${key}`);
              }
              const customers = api.customers
                .filter((customer) => {
                  const type = searchParams.get('type');
                  if (type && customer.type !== type) return false;
                  const name = [
                    customer.lastName,
                    customer.firstName,
                    customer.middleName,
                  ]
                    .join(' ')
                    .toLowerCase();
                  const terms = (searchParams.get('fullName') ?? '')
                    .toLowerCase()
                    .split(/\s+/)
                    .filter(Boolean);
                  if (!terms.every((term) => name.includes(term))) return false;
                  const phone = searchParams.get('phone');
                  if (phone) {
                    let digits = phone.replace(/\D/g, '');
                    if (digits.startsWith('8')) digits = `+7${digits.slice(1)}`;
                    else if (digits.startsWith('7')) digits = `+${digits}`;
                    if (!digits || !customer.phoneNumber?.includes(digits))
                      return false;
                  }
                  return (['passportNumber', 'inn', 'kpp'] as const).every(
                    (key) => {
                      const value = searchParams.get(key);
                      return !value || customer[key]?.includes(value);
                    },
                  );
                })
                .sort(
                  (a, b) =>
                    (a.legalName ?? a.lastName ?? '').localeCompare(
                      b.legalName ?? b.lastName ?? '',
                      'ru-RU',
                    ) ||
                    (a.firstName ?? '').localeCompare(
                      b.firstName ?? '',
                      'ru-RU',
                    ) ||
                    a.id.localeCompare(b.id),
                );
              return route.fulfill({
                json: {
                  data: customers.slice((page - 1) * pageSize, page * pageSize),
                  total: customers.length,
                  page,
                  pageSize,
                },
              });
            }
            if (path === '/api/v1/auth/me') {
              api.identityReads++;
              return route.fulfill({ json: user });
            }
            if (path === '/api/v1/auth/csrf')
              return route.fulfill({ json: { csrfToken: 'fixture-token' } });
            if (path === '/api/v1/statistics/me') {
              if (api.role !== 'designer')
                return route.fulfill({
                  status: 403,
                  json: { message: 'You do not have access to this resource.' },
                });
              api.statisticsQueries.push(searchParams.toString());
              return route.fulfill({ json: api.statistics });
            }
            if (
              path === '/api/v1/blacklist/requests/summary' ||
              path === '/api/v1/blacklist/requests'
            ) {
              const visible = api.blacklistRequests.filter(
                (item) => api.role === 'admin' || item.createdBy.id === user.id,
              );
              if (path.endsWith('/summary'))
                return route.fulfill({
                  json: {
                    pending: visible.filter((item) => item.status === 'pending')
                      .length,
                  },
                });
              for (const key of searchParams.keys()) {
                if (!['page', 'pageSize', 'status'].includes(key))
                  api.unexpected.push(
                    `Unexpected blacklist request parameter: ${key}`,
                  );
              }
              const status = searchParams.get('status');
              const rows = visible.filter(
                (item) => !status || item.status === status,
              );
              const page = Number(searchParams.get('page') ?? 1);
              const pageSize = Number(searchParams.get('pageSize') ?? 25);
              return route.fulfill({
                json: {
                  data: rows.slice((page - 1) * pageSize, page * pageSize),
                  total: rows.length,
                  page,
                  pageSize,
                },
              });
            }
            if (path === '/api/v1/blacklist/order-options') {
              return route.fulfill({
                json: {
                  data: [
                    ...new Set(
                      api.blacklist.flatMap(({ orderNumber }) =>
                        orderNumber === null ? [] : [orderNumber],
                      ),
                    ),
                  ].sort((a, b) => a.localeCompare(b, 'ru-RU')),
                },
              });
            }
            if (path === '/api/v1/blacklist') {
              const page = Number(searchParams.get('page') ?? 1);
              const pageSize = Number(searchParams.get('pageSize') ?? 25);
              const normalizePhone = (value: string | null | undefined) => {
                const digits = value?.replace(/\D/g, '') ?? '';
                if (digits.length === 10) return `7${digits}`;
                if (digits.length === 11 && digits.startsWith('8'))
                  return `7${digits.slice(1)}`;
                return digits;
              };
              const moscowDate = (value: string) => {
                const parts = new Intl.DateTimeFormat('ru-RU', {
                  timeZone: 'Europe/Moscow',
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                }).formatToParts(new Date(value));
                const part = (type: Intl.DateTimeFormatPartTypes) =>
                  parts.find((item) => item.type === type)?.value ?? '';
                return `${part('year')}-${part('month')}-${part('day')}`;
              };
              const createdFrom = searchParams.get('createdFrom');
              const createdTo = searchParams.get('createdTo');
              const fields = ['fullName', 'phone', 'orderNumber'] as const;
              const entries = api.blacklist.filter((entry) => {
                const matchesFields = fields.every((field) => {
                  const needle = searchParams.get(field)?.toLocaleLowerCase();
                  if (!needle) return true;
                  const value =
                    field === 'phone'
                      ? normalizePhone(entry.phoneNumber)
                      : entry[field]?.toLocaleLowerCase();
                  const normalizedNeedle =
                    field === 'phone' ? normalizePhone(needle) : needle;
                  return value?.includes(normalizedNeedle);
                });
                const date = moscowDate(entry.createdAt);
                return (
                  matchesFields &&
                  (!createdFrom || date >= createdFrom) &&
                  (!createdTo || date <= createdTo)
                );
              });
              return route.fulfill({
                json: {
                  data: entries.slice((page - 1) * pageSize, page * pageSize),
                  total: entries.length,
                  page,
                  pageSize,
                },
              });
            }
            if (path === '/api/v1/orders/filter-options') {
              const showroomMap = new Map(
                api.orders
                  .filter((order) => order.showroom)
                  .map((order) => [order.showroom!.id, order.showroom!]),
              );
              const creatorMap = new Map(
                api.orders.map((order) => [
                  order.createdBy.id,
                  order.createdBy,
                ]),
              );
              const customerMap = new Map(
                api.orders
                  .filter((order) => order.customer)
                  .map((order) => [order.customer!.id, order.customer!]),
              );
              return route.fulfill({
                json: {
                  customers: [...customerMap.values()].map((customer) => ({
                    id: customer.id,
                    name:
                      customer.type === 'legalEntity'
                        ? customer.legalName!
                        : [
                            customer.lastName,
                            customer.firstName,
                            customer.middleName,
                          ]
                            .filter(Boolean)
                            .join(' '),
                  })),
                  showrooms: [...showroomMap.values()].map((showroom) => ({
                    id: showroom.id,
                    code: showroom.code,
                    name: showroom.name,
                    isActive: showroom.isActive,
                  })),
                  creators: [...creatorMap.values()].map((creator) => ({
                    id: creator.id,
                    name: creator.name,
                  })),
                },
              });
            }
            if (path === '/api/v1/orders') {
              api.orderReads++;
              api.orderQueries.push(searchParams.toString());
              const page = Number(searchParams.get('page') ?? 1);
              const pageSize = Number(searchParams.get('pageSize') ?? 25);
              const number = searchParams.get('number')?.toLocaleLowerCase();
              const customerId = searchParams.get('customerId');
              const showroomId = searchParams.get('showroomId');
              const createdById = searchParams.get('createdById');
              const hasInstallment = searchParams.get('hasInstallment');
              const orderDateFrom = searchParams.get('orderDateFrom');
              const orderDateTo = searchParams.get('orderDateTo');
              const installmentPaymentDateFrom = searchParams.get(
                'installmentPaymentDateFrom',
              );
              const installmentPaymentDateTo = searchParams.get(
                'installmentPaymentDateTo',
              );
              const orders = api.orders.filter((order) => {
                const unpaidInstallments = order.hasInstallment
                  ? (order.contracts
                      .find((contract) => contract.kind === 'furniture')
                      ?.installmentPlan?.schedule.filter(
                        (item) => Number(item.balance) > 0,
                      ) ?? [])
                  : [];
                const matchesInstallmentPaymentDate =
                  !installmentPaymentDateFrom && !installmentPaymentDateTo
                    ? true
                    : unpaidInstallments.some(
                        (item) =>
                          (!installmentPaymentDateFrom ||
                            item.dueDate >= installmentPaymentDateFrom) &&
                          (!installmentPaymentDateTo ||
                            item.dueDate <= installmentPaymentDateTo),
                      );
                return (
                  (!number ||
                    order.number.toLocaleLowerCase().includes(number)) &&
                  (!customerId || order.customer?.id === customerId) &&
                  (!showroomId || order.showroom?.id === showroomId) &&
                  (!createdById || order.createdBy.id === createdById) &&
                  (hasInstallment === null ||
                    order.hasInstallment === (hasInstallment === 'true')) &&
                  (!orderDateFrom || order.orderDate >= orderDateFrom) &&
                  (!orderDateTo || order.orderDate <= orderDateTo) &&
                  matchesInstallmentPaymentDate
                );
              });
              return route.fulfill({
                json: {
                  data: orders.slice((page - 1) * pageSize, page * pageSize),
                  total: orders.length,
                  page,
                  pageSize,
                },
              });
            }
            const paymentMatch = path.match(
              /^\/api\/v1\/contracts\/([^/]+)\/payments$/,
            );
            if (paymentMatch) {
              const data = api.payments.get(paymentMatch[1]) ?? [];
              const paidAmount = data
                .reduce(
                  (total, payment) =>
                    total +
                    Number(payment.amount) *
                      (payment.direction === 'receipt' ? 1 : -1),
                  0,
                )
                .toFixed(2);
              return route.fulfill({ json: { data, paidAmount } });
            }
            if (path === `/api/v1/orders/${fixtureOrder.id}`)
              return route.fulfill({ json: api.orders[0] });
          }
          const attachmentMatch = path.match(
            /^\/api\/v1\/orders\/([^/]+)\/attachments(?:\/([^/]+))?$/,
          );
          if (
            api.allowMutations &&
            attachmentMatch &&
            ['POST', 'PATCH'].includes(method)
          ) {
            const orderId = attachmentMatch[1];
            const existing = api.attachments.get(orderId) ?? [];
            if (method === 'POST') {
              const multipart =
                request.postDataBuffer()?.toString('utf8') ?? '';
              const displayName =
                multipart.match(
                  /name="displayName"\r\n\r\n([^\r]+)\r\n/,
                )?.[1] ?? 'layout';
              const attachment: OrderAttachment = {
                id: `attachment-${existing.length + 1}`,
                orderId,
                displayName,
                originalName: 'layout.pdf',
                mediaType: 'application/pdf',
                sizeBytes: '18',
                uploadedBy: { id: user.id, name: user.name },
                createdAt: '2026-10-21T12:00:00.000Z',
              };
              api.attachments.set(orderId, [attachment, ...existing]);
              api.mutations.push({ method, path, body: { displayName } });
              return route.fulfill({ status: 201, json: attachment });
            }
            const body = request.postDataJSON();
            const attachment = existing.find(
              (item) => item.id === attachmentMatch[2],
            );
            if (!attachment)
              return route.fulfill({
                status: 404,
                json: { message: 'Attachment not found.' },
              });
            attachment.displayName = body.displayName;
            api.mutations.push({ method, path, body });
            return route.fulfill({ json: attachment });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            /^\/api\/v1\/blacklist\/requests\/[^/]+\/(approve|reject)$/.test(
              path,
            )
          ) {
            if (api.role !== 'admin')
              return route.fulfill({
                status: 403,
                json: { message: 'Forbidden' },
              });
            const id = path.split('/').at(-2)!;
            const item = api.blacklistRequests.find((entry) => entry.id === id);
            if (!item)
              return route.fulfill({
                status: 404,
                json: { message: 'Заявка не найдена.' },
              });
            if (item.status !== 'pending')
              return route.fulfill({
                status: 409,
                json: { message: 'Заявка уже рассмотрена. Обновите список.' },
              });
            const approve = path.endsWith('/approve');
            const body = approve ? null : request.postDataJSON();
            if (!approve && !body.reason?.trim())
              return route.fulfill({
                status: 400,
                json: { message: 'Укажите причину отклонения.' },
              });
            item.status = approve ? 'approved' : 'rejected';
            item.reviewedBy = { id: user.id, name: user.name };
            item.reviewedAt = '2026-10-28T12:00:00.000Z';
            item.rejectionReason = approve ? null : body.reason.trim();
            if (approve) {
              item.entryId = `30000000-0000-4000-8000-${String(api.blacklist.length + 1).padStart(12, '0')}`;
              api.blacklist.unshift({
                ...item,
                id: item.entryId,
                createdBy: item.reviewedBy,
                createdAt: item.reviewedAt,
              });
            }
            api.mutations.push({ method, path, body });
            return route.fulfill({ json: item });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            ['/api/v1/blacklist', '/api/v1/blacklist/requests'].includes(path)
          ) {
            if (
              (path === '/api/v1/blacklist' && api.role !== 'admin') ||
              (path.endsWith('/requests') && api.role !== 'designer')
            )
              return route.fulfill({
                status: 403,
                json: { message: 'You do not have access to this resource.' },
              });
            const body = request.postDataJSON();
            const customer = api.customers.find(
              (candidate) => candidate.id === body.customerId,
            );
            const order = api.orders.find(
              (candidate) => candidate.id === body.orderId,
            );
            const entry: BlacklistEntry = {
              id: `30000000-0000-4000-8000-${String(api.blacklist.length + 1).padStart(12, '0')}`,
              customerId: customer?.id ?? null,
              fullName: customer
                ? [customer.lastName, customer.firstName, customer.middleName]
                    .filter(Boolean)
                    .join(' ')
                : [body.lastName, body.firstName, body.middleName]
                    .filter(Boolean)
                    .join(' '),
              lastName: customer?.lastName ?? body.lastName,
              firstName: customer?.firstName ?? body.firstName,
              middleName: customer?.middleName ?? body.middleName ?? null,
              phoneNumber:
                customer?.phoneNumber ?? canonicalPhone(body.phoneNumber),
              address: order?.address ?? null,
              orderNumber: order?.number ?? null,
              reason: body.reason,
              createdBy: { id: user.id, name: user.name },
              createdAt: '2026-10-27T12:00:00.000Z',
            };
            const pending = path.endsWith('/requests');
            const item: BlacklistRequest = {
              ...entry,
              id: `40000000-0000-4000-8000-${String(api.blacklistRequests.length + 1).padStart(12, '0')}`,
              status: pending ? 'pending' : 'approved',
              reviewedBy: pending ? null : entry.createdBy,
              reviewedAt: pending ? null : entry.createdAt,
              rejectionReason: null,
              entryId: pending ? null : entry.id,
            };
            api.blacklistRequests.unshift(item);
            if (!pending) api.blacklist.unshift(entry);
            api.mutations.push({ method, path, body });
            return route.fulfill({ status: 201, json: pending ? item : entry });
          }
          if (
            api.allowMutations &&
            ['PATCH', 'DELETE'].includes(method) &&
            /^\/api\/v1\/blacklist\/[^/]+$/.test(path)
          ) {
            if (api.role !== 'admin')
              return route.fulfill({
                status: 403,
                json: { message: 'You do not have access to this resource.' },
              });
            const id = decodeURIComponent(path.split('/').at(-1)!);
            const entry = api.blacklist.find((item) => item.id === id);
            if (!entry)
              return route.fulfill({
                status: 404,
                json: { message: 'Blacklist entry not found.' },
              });
            if (method === 'DELETE') {
              api.mutations.push({ method, path, body: null });
              api.blacklist = api.blacklist.filter((item) => item.id !== id);
              api.blacklistRequests.forEach((item) => {
                if (item.entryId === id) item.entryId = null;
              });
              return route.fulfill({ status: 204, body: '' });
            }
            const body = request.postDataJSON();
            const updated: BlacklistEntry = {
              ...entry,
              lastName: body.lastName.trim(),
              firstName: body.firstName.trim(),
              middleName: body.middleName?.trim() || null,
              phoneNumber: canonicalPhone(body.phoneNumber),
              reason: body.reason.trim(),
              fullName: [
                body.lastName.trim(),
                body.firstName.trim(),
                body.middleName?.trim(),
              ]
                .filter(Boolean)
                .join(' '),
            };
            api.blacklist = api.blacklist.map((item) =>
              item.id === id ? updated : item,
            );
            api.mutations.push({ method, path, body });
            return route.fulfill({ json: updated });
          }
          if (
            api.allowMutations &&
            ['POST', 'PATCH'].includes(method) &&
            (path === '/api/v1/showrooms' ||
              /^\/api\/v1\/showrooms\/[^/]+$/.test(path))
          ) {
            if (api.role !== 'admin')
              return route.fulfill({
                status: 403,
                json: { message: 'You do not have access to this resource.' },
              });
            const body = request.postDataJSON();
            api.mutations.push({ method, path, body });
            if (method === 'POST') {
              if (api.showrooms.some((showroom) => showroom.code === body.code))
                return route.fulfill({
                  status: 409,
                  json: { message: 'Duplicate showroom code.' },
                });
              const showroom: Showroom = {
                id: `10000000-0000-4000-8000-${String(api.showrooms.length + 1).padStart(12, '0')}`,
                code: body.code,
                name: body.name,
                address: body.address || null,
                phoneNumber: canonicalPhone(body.phoneNumber),
                paymentUrl: body.paymentUrl?.trim() || null,
                isActive: true,
                version: 0,
                createdAt: '2026-10-20T12:00:00.000Z',
                updatedAt: '2026-10-20T12:00:00.000Z',
              };
              api.showrooms.unshift(showroom);
              return route.fulfill({ status: 201, json: showroom });
            }
            const id = path.split('/').at(-1)!;
            const showroom = api.showrooms.find((item) => item.id === id);
            if (!showroom)
              return route.fulfill({
                status: 404,
                json: { message: 'Showroom not found.' },
              });
            if (body.version !== showroom.version)
              return route.fulfill({
                status: 409,
                json: { message: 'Showroom has changed.' },
              });
            const updated: Showroom = {
              ...showroom,
              ...body,
              address: body.address ?? showroom.address,
              phoneNumber:
                body.phoneNumber === null
                  ? null
                  : (canonicalPhone(body.phoneNumber) ?? showroom.phoneNumber),
              version: showroom.version + 1,
              updatedAt: '2026-10-20T12:00:00.000Z',
            };
            api.showrooms = api.showrooms.map((item) =>
              item.id === id ? updated : item,
            );
            api.orders = api.orders.map((order) =>
              order.showroom?.id === id
                ? {
                    ...order,
                    showroom: {
                      id: updated.id,
                      code: updated.code,
                      name: updated.name,
                      address: updated.address,
                      isActive: updated.isActive,
                    },
                  }
                : order,
            );
            return route.fulfill({ json: updated });
          }
          if (
            api.allowMutations &&
            method === 'PATCH' &&
            path === '/api/v1/factory-settings'
          ) {
            if (api.role !== 'admin')
              return route.fulfill({
                status: 403,
                json: { message: 'You do not have access to this resource.' },
              });
            const body = request.postDataJSON();
            if (body.version !== api.settings.version)
              return route.fulfill({
                status: 409,
                json: { message: 'Settings have changed.' },
              });
            api.mutations.push({ method, path, body });
            api.settings = {
              sellerLegalName: body.sellerLegalName,
              sellerDirectorName: body.sellerDirectorName,
              prepaymentPercent: Number(body.prepaymentPercent).toFixed(2),
              installmentPrepaymentPercent: Number(
                body.installmentPrepaymentPercent,
              ).toFixed(2),
              assemblyPercent: Number(body.assemblyPercent).toFixed(2),
              liftingPercent: Number(body.liftingPercent).toFixed(2),
              installmentMaxValue: Number(body.installmentMaxValue).toFixed(2),
              version: api.settings.version + 1,
              updatedAt: '2026-10-10T12:00:00.000Z',
            };
            return route.fulfill({ json: api.settings });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            /^\/api\/v1\/contracts\/[^/]+\/documents$/.test(path)
          ) {
            const contractId = path.split('/').at(-2)!;
            const document = {
              id: `document-${api.mutations.length + 1}`,
              contractId,
              kind: 'main' as const,
              revision: 1,
              templateVersion: 'furniture-docx-v1-fixture',
              generatedAt: '2026-10-13T12:00:00.000Z',
            };
            api.mutations.push({ method, path, body: null });
            api.orders = api.orders.map((order) => ({
              ...order,
              contracts: order.contracts.map((contract) =>
                contract.id === contractId
                  ? {
                      ...contract,
                      issuedAt: document.generatedAt,
                      latestDocument: document,
                    }
                  : contract,
              ),
            }));
            return route.fulfill({ status: 201, json: document });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            /^\/api\/v1\/contracts\/[^/]+\/documents\/mandatory$/.test(path)
          ) {
            const contractId = path.split('/').at(-3)!;
            const document = {
              id: `mandatory-document-${api.mutations.length + 1}`,
              contractId,
              kind: 'mandatory' as const,
              revision: 1,
              templateVersion: 'mandatory-contract-docx-v1-fixture',
              generatedAt: '2026-10-13T12:00:00.000Z',
            };
            api.mutations.push({ method, path, body: null });
            api.orders = api.orders.map((order) => ({
              ...order,
              contracts: order.contracts.map((contract) =>
                contract.id === contractId
                  ? {
                      ...contract,
                      mandatoryIssuedAt: document.generatedAt,
                      latestMandatoryDocument: document,
                    }
                  : contract,
              ),
            }));
            return route.fulfill({ status: 201, json: document });
          }
          if (
            method === 'GET' &&
            /^\/api\/v1\/contracts\/[^/]+\/documents\/mandatory\/latest$/.test(
              path,
            )
          ) {
            return route.fulfill({
              status: 200,
              contentType: 'application/pdf',
              headers: {
                'Content-Disposition':
                  'attachment; filename="mandatory-contract.pdf"',
              },
              body: '%PDF-1.3 mandatory fixture',
            });
          }
          if (
            method === 'GET' &&
            /^\/api\/v1\/contracts\/[^/]+\/documents\/latest$/.test(path)
          ) {
            return route.fulfill({
              status: 200,
              contentType: 'application/pdf',
              headers: {
                'Content-Disposition': 'attachment; filename="contract.pdf"',
              },
              body: '%PDF-1.3 fixture',
            });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            path === '/api/v1/users'
          ) {
            if (api.role !== 'admin')
              return route.fulfill({
                status: 403,
                json: { message: 'Forbidden' },
              });
            const body = request.postDataJSON();
            api.mutations.push({ method, path, body });
            const firstName = String(body.firstName).trim();
            const lastName = String(body.lastName).trim();
            const middleName = body.middleName
              ? String(body.middleName).trim()
              : null;
            const user: User = {
              id: `user-${api.users.length}`,
              name: [lastName, firstName, middleName].filter(Boolean).join(' '),
              firstName,
              lastName,
              middleName,
              email: body.email,
              role: body.role,
              createdAt: fixtureOrder.createdAt,
            };
            api.users.unshift(user);
            return route.fulfill({ status: 201, json: user });
          }
          const userMutationMatch = path.match(/^\/api\/v1\/users\/([^/]+)$/);
          if (
            userMutationMatch &&
            ['PATCH', 'DELETE'].includes(method) &&
            api.role !== 'admin'
          )
            return route.fulfill({
              status: 403,
              json: { message: 'Forbidden' },
            });
          if (
            api.allowMutations &&
            userMutationMatch &&
            ['PATCH', 'DELETE'].includes(method)
          ) {
            const id = decodeURIComponent(userMutationMatch[1]);
            const index = api.users.findIndex((item) => item.id === id);
            if (index < 0)
              return route.fulfill({
                status: 404,
                json: { message: 'Пользователь не найден.' },
              });
            const body = method === 'PATCH' ? request.postDataJSON() : null;
            api.mutations.push({ method, path, body });
            if (method === 'DELETE') {
              api.users.splice(index, 1);
              return route.fulfill({ status: 204 });
            }
            const existing = api.users[index];
            const updated: User = {
              ...existing,
              ...body,
              middleName:
                body.middleName === undefined
                  ? existing.middleName
                  : body.middleName || null,
              name: [
                body.lastName ?? existing.lastName,
                body.firstName ?? existing.firstName,
                body.middleName === undefined
                  ? existing.middleName
                  : body.middleName,
              ]
                .filter(Boolean)
                .join(' '),
            };
            delete (updated as User & { password?: string }).password;
            api.users[index] = updated;
            return route.fulfill({ json: updated });
          }
          if (
            api.allowMutations &&
            ['PATCH', 'DELETE'].includes(method) &&
            /^\/api\/v1\/customers\/[^/]+$/.test(path)
          ) {
            const id = decodeURIComponent(path.split('/').at(-1)!);
            const customer = api.customers.find((item) => item.id === id);
            if (method === 'DELETE' && api.role !== 'admin')
              return route.fulfill({
                status: 403,
                json: { message: 'You do not have access to this resource.' },
              });
            if (!customer)
              return route.fulfill({
                status: 404,
                json: { message: 'Customer not found.' },
              });
            if (
              method === 'DELETE' &&
              api.orders.some((order) => order.customer?.id === id)
            )
              return route.fulfill({
                status: 409,
                json: { message: 'Customer has linked orders.' },
              });
            const body = method === 'PATCH' ? request.postDataJSON() : null;
            if (method === 'PATCH' && body.version !== customer.version)
              return route.fulfill({
                status: 409,
                json: {
                  message: 'Customer has changed. Reload before editing.',
                },
              });
            api.mutations.push({ method, path, body });
            if (method === 'DELETE') {
              api.customers = api.customers.filter((item) => item.id !== id);
              return route.fulfill({ status: 204 });
            }
            const updated: Customer = {
              ...customer,
              ...body,
              middleName: body.middleName || null,
              email: body.email?.trim() || null,
              passportNumber: body.passportNumber?.trim() || null,
              passportIssuedBy: body.passportIssuedBy?.trim() || null,
              version: customer.version + 1,
              updatedAt: '2026-10-11T12:00:00.000Z',
            };
            api.customers = api.customers.map((item) =>
              item.id === id ? updated : item,
            );
            api.orders = api.orders.map((order) =>
              order.customer?.id === id
                ? { ...order, customer: updated }
                : order,
            );
            return route.fulfill({ json: updated });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            path === '/api/v1/customers'
          ) {
            const body = request.postDataJSON();
            api.mutations.push({ method, path, body });
            const legal = body.type === 'legalEntity';
            const customer: Customer = {
              ...body,
              id: `customer-${api.customers.length}`,
              type: legal ? 'legalEntity' : 'individual',
              firstName: legal ? null : body.firstName,
              lastName: legal ? null : body.lastName,
              middleName: legal ? null : body.middleName || null,
              phoneNumber: legal ? null : canonicalPhone(body.phoneNumber),
              email: legal ? null : body.email?.trim() || null,
              passportNumber: legal
                ? null
                : body.passportNumber?.trim() || null,
              passportIssuedBy: legal
                ? null
                : body.passportIssuedBy?.trim() || null,
              legalName: legal ? body.legalName : null,
              inn: legal ? body.inn : null,
              kpp: legal ? body.kpp : null,
              ogrn: legal ? body.ogrn : null,
              bik: legal ? body.bik : null,
              settlementAccount: legal ? body.settlementAccount : null,
              bankName: legal ? body.bankName : null,
              directorName: legal ? body.directorName : null,
              canChangeType: true,
              version: 0,
              updatedAt: '2026-10-11T12:00:00.000Z',
            };
            api.customers.push(customer);
            return route.fulfill({ status: 201, json: customer });
          }
          if (
            api.allowMutations &&
            method === 'POST' &&
            /^\/api\/v1\/contracts\/[^/]+\/payments$/.test(path)
          ) {
            if (!['admin', 'designer'].includes(api.role))
              return route.fulfill({
                status: 403,
                json: { message: 'You do not have access to this resource.' },
              });
            const contractId = path.split('/').at(-2)!;
            const body = request.postDataJSON();
            const recordedById =
              api.role === 'designer' ? user.id : body.recordedById;
            const recordedBy = [user, ...api.users].find(
              (candidate) => candidate.id === recordedById,
            );
            if (!recordedBy || !['admin', 'designer'].includes(recordedBy.role))
              return route.fulfill({
                status: 400,
                json: { message: 'Invalid payment recipient.' },
              });
            api.mutations.push({ method, path, body });
            const contract = api.orders
              .flatMap((order) => order.contracts)
              .find((candidate) => candidate.id === contractId);
            const payment: ContractPayment = {
              id: `payment-${api.mutations.length}`,
              contractId,
              amount: Number(body.amount).toFixed(2),
              direction: 'receipt',
              receivedAt: body.receivedAt,
              method: body.method || null,
              purpose:
                contract?.kind === 'services' ? 'Оплата' : body.purpose || null,
              installmentDueDate:
                contract?.installmentPlan?.schedule.find(
                  (item) => item.id === body.installmentScheduleItemId,
                )?.dueDate ?? null,
              reversesId: null,
              recordedById,
              recordedBy: {
                id: recordedBy.id,
                name: recordedBy.name,
                role: recordedBy.role,
              },
              createdAt: '2026-10-11T12:00:00.000Z',
            };
            api.payments.set(contractId, [
              ...(api.payments.get(contractId) ?? []),
              payment,
            ]);
            return route.fulfill({ status: 201, json: payment });
          }
          if (
            api.allowMutations &&
            ['POST', 'PATCH', 'DELETE'].includes(method) &&
            (path === '/api/v1/orders' ||
              path === `/api/v1/orders/${fixtureOrder.id}`)
          ) {
            const body = method === 'DELETE' ? null : request.postDataJSON();
            api.mutations.push({ method, path, body });
            if (method === 'DELETE') {
              api.orders = [];
              return route.fulfill({ status: 204 });
            }
            // Fixtures simulate presentation responses; backend validation belongs to API tests.
            const result: Order = {
              ...fixtureOrder,
              ...body,
              address: body.address?.trim() || null,
              floor: body.floor ?? null,
              elevator: body.elevator ?? null,
              customer:
                api.customers.find(
                  (customer) => customer.id === body.customerId,
                ) ?? null,
              showroom:
                api.showrooms.find(
                  (showroom) => showroom.id === body.showroomId,
                ) ?? null,
              contractNumber:
                String(body.contractNumber).replace(/(?:\/Р)+$/u, '') +
                (body.hasInstallment ? '/Р' : ''),
              number: String(body.contractNumber).replace(/(?:\/Р)+$/u, ''),
              installmentPeriod: body.hasInstallment
                ? body.installmentPeriod
                : null,
              installmentSum: body.hasInstallment
                ? (Number(body.productCost) - Number(body.prepayment)).toFixed(
                    2,
                  )
                : null,
              installmentMonthlyPayment: body.hasInstallment
                ? (
                    (Number(body.productCost) - Number(body.prepayment)) /
                    Number(body.installmentPeriod)
                  ).toFixed(2)
                : null,
              productCost: Number(body.productCost).toFixed(2),
              prepayment: Number(body.prepayment).toFixed(2),
              deliveryCost: Number(body.deliveryCost).toFixed(2),
              assemblyCost: Number(body.assemblyCost).toFixed(2),
              liftingCost: Number(body.liftingCost ?? 0).toFixed(2),
              servicesCost: (
                Number(body.deliveryCost) + Number(body.assemblyCost)
              ).toFixed(2),
              contracts: fixtureOrder.contracts,
              totalCost: (
                Number(body.productCost) +
                Number(body.deliveryCost) +
                Number(body.assemblyCost) +
                Number(body.liftingCost ?? 0)
              ).toFixed(2),
              paidAmount: '0.00',
              balance: (
                Number(body.productCost) +
                Number(body.deliveryCost) +
                Number(body.assemblyCost) +
                Number(body.liftingCost ?? 0)
              ).toFixed(2),
              version: method === 'PATCH' ? api.orders[0].version + 1 : 0,
            };
            api.orders = [result];
            return route.fulfill({
              status: method === 'POST' ? 201 : 200,
              json: result,
            });
          }
          api.unexpected.push(`${method} ${path}`);
          return route.abort('blockedbyclient');
        },
      );
      await use(api);
      expect(
        api.unexpected,
        'All API requests must be mocked; none may reach a backend.',
      ).toEqual([]);
      expect(errors, 'The UI must not throw browser errors.').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
