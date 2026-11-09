# Backend features and frontend consumers

The backend exposes product features needed by the current frontend. Supporting
security, storage, document rendering, deployment checks and maintenance commands
remain necessary even when the browser does not call them directly.

## Consumer map

| Backend surface                                           | Frontend consumer under `apps/frontend/src`                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Authentication, CSRF and sessions                         | `auth/providers.ts`, `api/client.ts`                                                            |
| Users                                                     | `features/users`, `api/data-provider.ts`                                                        |
| Orders, filters and installment schedules                 | `features/orders`, `api/data-provider.ts`                                                       |
| Customer lookup, pagination and mutations                 | `features/orders/customer-select.tsx`, `features/clients`, `features/customers`                 |
| Showrooms                                                 | `features/showrooms`, `features/orders/order-modal.tsx`, `api/data-provider.ts`                 |
| Factory settings and read-only percentages                | `features/settings`, `features/orders/order-modal.tsx`                                          |
| Contract payments and payment recipients                  | `features/orders/payment-history-modal.tsx`, `features/analytics/analytics-payment-records.tsx` |
| Main and mandatory contract PDFs                          | `features/orders/orders-page.tsx`                                                               |
| Attachment upload, rename, list and download              | `features/orders/order-attachments-modal.tsx`                                                   |
| Blacklist entries, requests and moderation                | `features/blacklist`                                                                            |
| Personal statistics                                       | `features/statistics/my-statistics-page.tsx`                                                    |
| Company overview, team, payments, composition and details | `features/analytics`                                                                            |
| Company details/payment-details/team/mattress-series CSV  | `features/analytics/analytics-export.tsx` and section controls                                  |

`GET /api/v1/health` supports deployment/startup checks (including
`scripts/verify-docker.mjs`). Administrator bootstrap and demo-reset scripts are
operational tools, rather than unused product features.

## Removed product functionality

- Company buyer-list JSON and CSV endpoints, their pagination/search/segment/type
  filters, SQL, service methods, DTOs and unused frontend type/query key.
- Composition contract/service breakdowns and service reconciliation, their CSV
  variants, unused comparison summary and summary fields/calculations.
- Current-month installment daily chart aggregation and its single-day `dueDate`
  drilldown filter. Current-month totals, lists and CSV remain.
- Company order-detail `customerId`, `serviceKind` and `withoutShowroom` filters
  whose opening actions no longer exist in the interface.

Buyer cohort counts and mattress-series quantities/prices remain because the
composition interface displays them. Overview contract-kind totals and drilldowns
remain because the overview uses them. Retired routes return 404; retired detail
filters and composition CSV table variants return 400. Generated OpenAPI and
frontend schemas, tests and fixtures follow the reduced contract.

This removal changes no Prisma models, migrations or stored records. Historical
proposals and verification notes describe the implementation at their original
date; the current API is documented in [analytics.md](analytics.md) and OpenAPI.
