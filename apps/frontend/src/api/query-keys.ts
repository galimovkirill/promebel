export const queryKeys = {
  orderFilterOptions: ['orders', 'filter-options'] as const,
  showrooms: {
    all: ['showrooms'] as const,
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
  companyAnalyticsFoundation: (query: string) =>
    ['statistics', 'company', 'foundation', query] as const,
  companyAnalyticsOverview: (query: string) =>
    ['statistics', 'company', 'overview', query] as const,
  companyAnalyticsPayments: (query: string) =>
    ['statistics', 'company', 'payments', query] as const,
  companyAnalyticsComposition: (query: string) =>
    ['statistics', 'company', 'composition', query] as const,
  companyAnalyticsBuyers: (query: string) =>
    ['statistics', 'company', 'buyers', query] as const,
  companyAnalyticsPaymentDetails: (query: string) =>
    ['statistics', 'company', 'payment-details', query] as const,
  companyAnalyticsTeam: (query: string) =>
    ['statistics', 'company', 'team', query] as const,
  companyAnalyticsDetails: (query: string) =>
    ['statistics', 'company', 'details', query] as const,
  blacklist: {
    all: ['blacklist'] as const,
    requestSummary: ['blacklist', 'requests', 'summary'] as const,
    requests: (query: string) => ['blacklist', 'requests', query] as const,
    orderOptions: ['blacklist', 'order-options'] as const,
    page: (query: string) => ['blacklist', query] as const,
  },
};
