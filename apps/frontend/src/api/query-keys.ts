export const queryKeys = {
  orderFilterOptions: ['orders', 'filter-options'] as const,
  showrooms: {
    all: ['showrooms'] as const,
    detail: (id?: string) => ['showrooms', 'payment-details', id] as const,
  },
  sessionIdentity: ['session', 'identity'] as const,
  clients: {
    all: ['clients'] as const,
    page: (page: number, pageSize: number, filters = '') =>
      ['clients', page, pageSize, filters] as const,
  },
  orderCustomers: {
    all: ['order-customers'] as const,
    search: (search: string) => ['order-customers', search] as const,
  },
  factorySettings: {
    all: ['factory-settings'] as const,
    assemblyPercent: ['factory-settings', 'assembly-percent'] as const,
    liftingPercent: ['factory-settings', 'lifting-percent'] as const,
  },
  contractPayments: (contractId?: string) =>
    ['contract-payments', contractId] as const,
  orderAttachments: (orderId?: string) =>
    ['order-attachments', orderId] as const,
  paymentRecipients: ['payment-recipients'] as const,
  myStatistics: (dateFrom: string, dateTo: string) =>
    ['statistics', 'me', dateFrom, dateTo] as const,
  blacklist: {
    all: ['blacklist'] as const,
    requestSummary: ['blacklist', 'requests', 'summary'] as const,
    requests: (query: string) => ['blacklist', 'requests', query] as const,
    orderOptions: ['blacklist', 'order-options'] as const,
    page: (query: string) => ['blacklist', query] as const,
  },
};
