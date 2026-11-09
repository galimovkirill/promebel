# Company analytics

Stages 1–6 implement the company overview, showroom/creator comparisons,
payment/installment analysis, customer/composition analysis and CSV exports at `/analytics`. Only `admin` may
open the page or read its API; designers retain their separate
[`/my-statistics`](my-statistics.md) page. Anonymous/expired sessions must sign
in again. Navigation visibility, route guards and API role guards enforce the
restriction independently.

## Available interface

The «Обзор» tab contains four KPI cards, order and payment dynamics,
the furniture/mattress/services value mix and the «Показатели салонов» table.
The «Оплаты под контролем» card and its overview-only detail modes
`balance`/`upcoming` have been removed. The overview-only `overdue` detail
mode has also been retired after moving «Требует внимания» to «Рассрочки». Those modes now return 400 on
`details` and `details.csv`; the separate payment-detail endpoints retain them.
The overview no longer calculates or returns `exposure` or `overdueOrderCount`.
Installment allocation and schedule-balance queries now belong exclusively to
the payments query. The duplicate «Требует внимания» block has been removed.
The «Просроченные рассрочки» card opens the full overdue-payment list.
Contract balance and full exposure
calculations belong to the payments query/DTO and remain available in
«Рассрочки». Deploy the updated frontend with this deliberately narrowed API
contract. Schema, stored records and demo-reset data/deletion order are unchanged.
In «Обзор», furniture is split by the order's `productType` into
«Корпусная мебель» and «Кровати». Legacy NULL types count as cabinet furniture
for analytics only; stored orders remain unchanged. Mattress and services totals
remain separate. Each category opens its matching contract amounts and CSV
export, with the same period/showroom/creator filters. The overview API retains
`mix.furniture` as a compatible total and adds `mix.cabinetFurniture` and
`mix.bed`; the displayed four parts reconcile to the full order amount.
The «Клиенты и состав» tab retains its contract-kind breakdown.
KPI cards, chart bars, showroom rows and mix legend entries open
server-paginated detail drawers. The chart has an exact-value table alternative;
«Все салоны» opens all matching showroom aggregates within the overview.
Supplementary coverage and methodology sections and their unused API metadata
have been removed.
Showroom filters offer existing showrooms, including archived ones. Orders
require a showroom, so «Без салона» is no longer offered. Old interface links
with `showroomIds=unassigned` show the filter warning and allow resetting the
filters; the API continues accepting the value for compatibility.
The core sections of the [product plan](proposals/company-analytics.md#delivery-plan)
are implemented, including the optional CSV export stage.

### CSV export

CSV controls export orders and scoped detail lists, payment/current-installment
records, showrooms, creators, buyers, contract mix, services and mattress series.
Exports use the applied shared and section filters, not draft changes. Creator
search and showroom/creator table sorting are retained. Pagination is ignored:
the download contains every matching row, up to 10,000. Larger results return
422 with a Russian instruction to narrow the filters; no partial file is sent.
Empty sections disable their export control. Loading, session/permission errors
and retry feedback appear next to the control, including on phones.

Files use UTF-8 with BOM, semicolon delimiters, quoted cells and CRLF. A metadata
preamble records the resolved filters/period/comparison, order-date, payment-date
or current balance basis, current calculation date where applicable, generation
time in Moscow, record count and full-result totals where available. Monetary
cells retain exact kopecks with a decimal comma;
untrusted text is protected against spreadsheet-formula injection. Unknown
mattress quantities remain unknown, rather than zero. Spreadsheet import settings
can still affect how numeric cells are displayed.

Five admin-only endpoints under `/api/v1/statistics/company/` provide downloads:
`details.csv`, `payment-details.csv`, `buyers.csv`, `team.csv` and
`composition.csv`. The first three reuse their JSON endpoint's validated filters
and ignore valid pagination parameters. `team.csv` accepts `table=showrooms|creators`,
trimmed `search` (maximum 767 characters), `sort=name|count|amount|average|showroomCount`
and `direction=asc|desc`; showroom-count sorting is valid only for creators.
`composition.csv` accepts `table=contracts|services|mattressSeries`. Invalid inputs
return 400, anonymous sessions 401 and designers 403. Successful responses use
`text/csv`, an attachment filename and `Cache-Control: no-store`.

Each download uses one bounded SELECT snapshot. Records edited after the page
loaded can therefore change its exported results. This adds no background jobs,
new database indexes or production-volume performance guarantees.

### Customers and composition

«Клиенты и состав» is available at `/analytics?view=composition` with the shared
period, comparison and showroom/creator filters. The four summary tiles have
been removed, along with «Состав суммы заказов», «Услуги в деталях», their CSV
controls and the service-reconciliation warning. It contains a first/repeat split,
an individual/legal-entity donut and a mattress-series table.
«Покупатели за период», its search/filter controls and CSV button are removed.
Buyer segment and type summaries are informational, with no list-filter actions. Existing
overview/team/finance layouts and owner-requested simplifications are preserved.

Buyers are distinct non-null customer IDs on orders in the selected period and
dimensions. A repeat buyer has an order dated **before the period start** in
their full history, across all showrooms and creators. Additional orders inside
the same period do not change a first buyer into a repeat buyer. Comparison
cohorts use their own period start. Customer duplicates, missing links and edits
to historical order dates limit this classification; it is not conversion or
customer registration analysis. Type proportions use distinct linked buyers as
their denominator, not orders. Unlinked orders remain in company/contract totals
and are disclosed separately.

Contract amounts are aggregated once per order before customer grouping; mix
parts sum to the selected order value. Contract-kind order counts can overlap.
Paid-service uptake is orders with a positive services-contract total divided
by **all selected orders**. Each service kind's uptake counts orders with a
positive line total for that kind, using the same denominator. Delivery,
assembly and other amounts use stored service-line totals. A separate
reconciliation reports contract total minus line total and the number of
mismatched contracts; differences are not silently assigned to a category.
Service drilldowns show only the selected service's amounts and orders with a
nonzero charge, rather than the entire services contract or order amount.

Mattress units sum stored detail quantities, not contract counts. Series are
grouped by trimmed stored names; blank/missing series use «Серия не указана».
Missing detail rows leave the complete group quantity and average unknown:
`knownQuantity` retains any known units, while `quantity` is `null` if the group
has missing details. The interface uses «Неизвестно»/«—» or an «≥» lower bound,
never invented zero units. The average unit amount is summed current mattress
contract value divided by quantity, rounded half-up to kopecks, and is available
only for a fully known positive quantity. Unknown-series drilldowns include
both blank series and absent details. Furniture categories and furniture units
are not inferred from these contracts.

### Payments and installments

Payments represent incoming money only. The API no longer exposes refund/net
metrics or payment-direction fields/filters; a retired `direction` query is
rejected with 400. See the [removal and rollout plan](proposals/remove-payment-reversals.md).

«Рассрочки» is available at `/analytics?view=payments`, with the same
applied filters and tab/history preservation. The separate receipts card,
«Сроки просрочки» breakdown and embedded «Платежи за период» ledger have been
removed from this tab. The receipt chart in «Обзор» still opens its paginated
ledger, including payment history and CSV export. Current-month and overdue
buttons retain their separate detail lists.
The overview retains its incoming-payment KPI for the payment-date period. Comparisons use the shared resolved
period; zero baselines do not produce misleading percentages.

In «Обзор», the payment chart loads independently with the shared applied
filters and its own loading/retry state. It shows receipts with selected-period bars and a comparison
line. Long periods group by day/week/month as in the overview. Exact tooltip
and table values use kopecks; only chart coordinates convert to floating point.
Counts are labelled «Операций всего». Opening a bar selects its date interval
in the paginated ledger, whose total covers all matching incoming payments.
There is no payment-direction selector.
Desktop pages contain 25 records; phones show 10 compact records per page.

The current section deliberately uses all order dates and today's Moscow date:

- Outstanding amounts sum positive contract balances; ordinary balances have
  no stored final due date and are not treated as overdue.
- Overdue amounts sum positive remaining scheduled installment balances
  strictly before today and count distinct matching orders. The removed
  «Сроки просрочки» block has no remaining `aging` response field or SQL
  aggregation. Its `bucket` query parameter is rejected with 400 on both JSON
  and CSV payment-detail endpoints. The full overdue list remains available.
- «Остаток к оплате на текущий месяц» replaces the due-today and next-30-day
  cards and chart. It sums positive unpaid installment schedule balances whose
  due dates fall from the first through the last day of the actual current
  Moscow month, including unpaid dates earlier in that month. Earlier-month
  arrears remain in the overdue totals. Ordinary contract balances and missing
  schedules have no attributable due date and are excluded from this metric.
  Showroom/creator filters apply; the analytics date range does not.
  The card, detail drawer and CSV use the same resolved
  `currentMonthPeriod`. The API returns `currentMonthAmount`,
  `currentMonthOrderCount`, and zero-filled `currentMonthDaily` (28–31 days).
  The daily chart and its date table are removed from the installments tab.
  `view=currentMonth` supports optional `dueDate` filtering within that month.
  Retired `dueToday`/`upcoming` modes now return 400, and their amount/count/daily
  fields have been removed. CSV metadata includes the actual due-date range,
  and its filename uses that month. Deploy frontend and backend together.
  The server resolves Moscow's current date for each request; the response
  displays its calculation date. Schema, stored data and demo-reset records
  and deletion order are unchanged.
- Partial/advance allocations reduce only their allocated schedule items. The query
  uses shared scoped order/contract/schedule facts and payment-specific
  balance/exposure calculations.
- Missing schedules are disclosed and excluded from date-based calculations.
  The warning opens the existing all-date list of affected orders. Overpaid
  contracts are disclosed separately and never offset another contract's debt.

Detail lists show contract/order links, customer display name, showroom, due
date, days overdue, scheduled amount, allocated amount and remaining amount
where applicable. Their «Платежи» actions open read-only full contract history
through the existing contract-payment API, outside the analytics period. Order
links open the existing contract-number search. Analytics adds no payment
creation actions or new write rules. Customer display names are returned
for these operational lists; passport, bank, phone and email fields are absent.

Recorded cash is not bank reconciliation, and remaining scheduled installments
are not a cash forecast. Payment-method grouping and prepayment shortfalls
remain deferred pending their own definitions/data audit.

### Showrooms and employees

«Сотрудники» is available at `/analytics?view=team`, alongside the
shared filter parameters. Switching tabs, applying/resetting filters and browser
back/forward preserve the active tab and applied filter scope. Draft filters
still apply only through «Применить».

Company summary KPI cards and the sortable «Показатели салонов» table appear
in «Обзор». The showroom table loads independently with its own loading/retry
state, uses the applied shared filters, and retains sorting, CSV export and
showroom drilldowns. The «Сотрудники» tab contains the searchable creator table.
Both use the existing team API and retain `view=team` for employee-tab URLs.
The comparative showroom ranking chart has been removed; showroom rows still
open their scoped analysis. Creator lists paginate locally; on phones they use
compact records. Wide showroom tables scroll inside their own container.
Both showroom and creator tables show order count, value, average order amount,
share of the filtered company value and value change against the comparison
period. Creators also show their number of linked showrooms in the current
period; missing showroom links do not count as a showroom.

All selected catalog showrooms and current employees remain visible with zero
metrics when inactive in the selected period. Archived showrooms retain their
history and an «Архив» badge. The API retains support for legacy unassigned
showroom aggregates, but the current schema requires customer and showroom
links for every order.

Selecting a showroom opens its period summary, order dynamics, creator breakdown
and paginated matching orders. Creator selections open orders scoped to that
creator and, when inside a showroom, that showroom too. Closing the analysis or
returning to «Обзор» retains the applied company filters. Attribution is
explicitly «По создателю заказа», includes administrators and uses today's role;
it is not historical role, assigned responsibility or employee productivity.

The «За все время» preset selects an explicit `allTime=true` mode from the
first stored order date or Moscow payment date through today in Moscow, with
comparison disabled. The boundary is global, so showroom/creator selections
retain the same period. With no historical records, the period is today.
Future-dated records are outside this period. The date control displays
«За все время»; selecting another preset restores manual date selection.
All analytics tabs, full-period details and CSV exports retain the mode;
chart drilldowns use their selected interval instead. Each request resolves
the boundary with a separate read before its existing aggregate query, so
concurrent edits between those reads can change the available history.
Ordinary explicit ranges remain limited to 366 days. The API accepts the
optional boolean `allTime`; when true, date parameters and comparisons other
than `none` are rejected. Omitted comparison resolves to `none`. Responses
include `scope.allTime=true` and concrete resolved dates. Older requests and
response shapes for ordinary ranges are preserved.

Filters include a 1–366-day date range, comparison mode, multiple showrooms
and multiple order creators. They apply together with «Применить» and are
saved in the URL, including browser back/forward navigation. Presets change
the draft; they do not fetch new data until applied. The matching preset is
highlighted and exposes `aria-pressed`; a custom range matching no preset
clears the highlight. Matching URL/restored dates also restore the highlight.
The all-time preset is matched by its explicit mode. If multiple date presets have identical dates, the most recently clicked one wins
while editing; otherwise the first match in displayed order is selected.
«Сбросить» returns to the
current Moscow month through today, all showrooms/creators and the preceding
equal-length comparison interval. On phones, filters open in a full-width
drawer. Selected values are displayed in the filter controls; only the
comparison-period text appears underneath, without duplicate filter tags.

Showrooms include active and archived locations. Creator
options include both current roles. Creator labels use surname and initials;
full names remain available through search and hover titles. IDs and stored
names are unchanged. Current role is not historical role or
designer assignment. Filter options expose only IDs, display names, showroom
codes/active flags and current role; emails/passwords/customer PII are absent.

## API

`GET /api/v1/statistics/company/overview` powers the page.
`GET /api/v1/statistics/company/composition` independently requires `admin` and
accepts the shared filters. It extends the shared response context with `summary`,
nullable `comparisonSummary`, contract `mix`, service rows, `serviceCoverage`
and `mattressSeries`. Monetary amounts are decimal strings; unknown mattress
quantities/averages are explicitly nullable.

`GET /api/v1/statistics/company/buyers` also requires `admin`. It accepts shared
filters plus optional `segment=first|repeat`, `type=individual|legalEntity`,
trimmed `search` (maximum 255 characters), `page` (1–1,000,000) and `pageSize`
(1–100, default 25). It returns resolved scope, paginated rows, total buyers and
their complete filtered order-value total. Rows include only customer ID,
display name/type, segment, first global order date, last selected order date,
selected order count/value and average. Names and metadata do not expose phone,
passport, email, bank details or employee credentials. Rows/count/sum use one
parameterized SELECT snapshot, ordered by value descending then name/ID.

`GET /api/v1/statistics/company/payments` powers the finance tab. It accepts the
shared period/comparison/showroom/creator filters and independently requires
`admin`. Its response extends the shared context with cash `summary`, nullable
`comparisonSummary`, zero-filled cash `daily`/`comparisonDaily`, current
`exposure` (including current-month amount/count),
`currentMonthPeriod` and 28–31 zero-filled `currentMonthDaily` dates. Money remains exact decimal strings.

`GET /api/v1/statistics/company/payment-details` accepts the same filters plus
`view=ledger|balance|overdue|currentMonth`, `page` (1–1,000,000) and `pageSize`
(1–100). Optional `dueDate=YYYY-MM-DD` applies only to `currentMonth`. Invalid combinations return 400 before querying. Unknown selected
IDs return 400; designers receive 403 and anonymous sessions 401.
The response contains scope, view, as-of date, page, page size, total record count,
exact full-result total amount and paginated rows. The `currentMonth` view
also returns its actual `currentMonthPeriod`. Ledger rows are individual
payments, balance rows are positive-balance contracts and schedule rows are
remaining schedule items. Current lists sort earliest date/ID first; the ledger
sorts newest date/ID first. Each response's rows/count/sum share a SELECT snapshot.

`GET /api/v1/statistics/company/team` powers the showroom/creator tab and its
showroom drilldowns. It accepts the same filters and independently requires
`admin`. Its response contains the shared scope/options context,
order-only `summary`, nullable `comparisonSummary`, zero-filled `daily` and
`comparisonDaily`, `showrooms` and `creators`. Each group has `metrics` and nullable
`comparison` with count, exact decimal-string value and nullable average.
Creator rows additionally include ID, full name, current role and `showroomCount`;
showroom rows include nullable ID, name and active flag. Shares and changes use
exact kopeck arithmetic in the interface. No email/customer PII is included.
One parameterized read-only SELECT aggregates contracts once per order before
grouping by showroom or creator, so the group sums reconcile to the same
response's summary. This is additive; the existing endpoints remain compatible.

`GET /api/v1/statistics/company/foundation` has been removed. Clients use the
overview, team, payments and composition endpoints directly. Their shared
response context contains only `scope` and `options`; unused `coverage`,
`generatedAt` and `methodologyVersion` fields are no longer returned. CSV files
still include their generation time.

| Parameter              | Meaning                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `dateFrom`, `dateTo`   | Calendar dates `YYYY-MM-DD`, both supplied or both omitted; at most 366 inclusive days |
| `comparison`           | `previous` (default), `year`, or `none`                                                |
| repeated `showroomIds` | UUIDs and/or `unassigned`; at most 50 distinct values                                  |
| repeated `creatorIds`  | Positive PostgreSQL BIGINT IDs; at most 50 distinct values                             |

Example:

```text
/api/v1/statistics/company/overview?dateFrom=2026-10-01&dateTo=2026-10-31&comparison=previous&showroomIds=unassigned&creatorIds=2
```

The response contains `scope` and `options`. `scope` returns the actual period, resolved
comparison dates (`null` for `none`) and canonical selections. Invalid dates,
oversized arrays, unsupported parameters/modes and unavailable selected IDs
return 400. Anonymous/expired sessions return 401; designers return 403 before
an aggregate query runs. All display errors are localized through the existing
frontend API client.

The overview adds `summary`, nullable `comparisonSummary`, zero-filled `daily`
and `comparisonDaily`, and `mix`. Showroom rankings come from the
team endpoint; the unused overview `showrooms` response field was removed. All money values are
decimal strings with two fractional digits; an average without orders is
`null`, displayed as «—». Zero comparison values
display «Нет базы для сравнения» rather than a percentage. For a negative
comparison base the interface displays an absolute change without a percentage.

In the payments response, `exposure.asOfDate` identifies the current Moscow business date. Its balances,
order counts and schedule-coverage counts use all order dates, restricted only
by the selected showroom/creator dimensions. They do not carry period-change
badges. Positive contract balances are summed independently; negative balances
are counted as overpayment exceptions and do not offset another contract.
Overdue means a positive remaining schedule-item balance dated before today.
The current-month window spans the first through last date of that calendar
month, including remaining unpaid items earlier in the same month. Missing schedules
are disclosed and excluded from these date-based amounts. As in existing
payment history, current balances use all currently recorded payment rows;
this is not a reconstructed historical or bank-reconciled balance.

### Details

`GET /api/v1/statistics/company/details` accepts the shared filters plus:

Overview furniture drilldowns accept `productType=cabinetFurniture|bed` only
with `view=orders` and `kind=furniture`. Cabinet furniture includes NULL order
types. The filter applies equally to rows, counts, full-result totals and CSV.

Composition drilldowns additionally accept an optional `customerId` UUID for
`orders`; `serviceKind=delivery|assembly|other` only with `kind=services`;
and either `mattressSeries` (1–255 characters) or `mattressDetails=unknown` only
with `kind=mattress`. These filters are exclusive to the `orders` view. Series
names match the normalized aggregate group. Invalid combinations return 400
before querying. Existing consumers without these additive filters retain
their previous behavior.

| Parameter  | Values                                                                                  |
| ---------- | --------------------------------------------------------------------------------------- |
| `view`     | `orders` (default), `payments`, `withoutShowroom`, `withoutCustomer`, `withoutSchedule` |
| `kind`     | Optional `furniture`, `mattress`, `services`; only valid for `orders`                   |
| `page`     | 1–1,000,000, default 1                                                                  |
| `pageSize` | 1–100, default 25                                                                       |

It returns the resolved `scope`, `view`, `basis`, `asOfDate`, `page`, `pageSize`,
`total`, exact `totalAmount` over the complete filtered result and paginated
`data`. Each row contains an ID, order ID, contract/order reference, date,
showroom name, creator name and amount.
No customer passport, bank details, email or password fields are returned.

`orders` and missing-link views have one row per order, with current contract
totals. A `kind` filter includes only that kind's contract amounts and excludes
orders without that kind; it does not show the entire order's amount.
`payments` has one row per incoming payment, filtered by
Moscow payment date independently of order date. Balance and scheduled-item
views use the separate payment-detail endpoint. `withoutSchedule` lists orders with missing installment schedules
across all order dates, matching the exposure warning. Its displayed amounts
are order totals, not estimated overdue amounts. Counts across views have
different grains and must not be summed together.

Each query uses a deterministic descending date/ID order and one SELECT
snapshot for the rows, count and sum. Unknown selected IDs return 400; each
endpoint independently requires `admin`. Detail links open the existing
contract-number search in `/orders`; they do not imply a new order-detail route.

All aggregates and options use one parameterized SQL SELECT statement, giving
each response a single statement snapshot. It has no data-writing operations,
locks, migrations or database configuration changes. Existing personal
statistics endpoints and types remain compatible.

## Lifting exclusion

Lifting is informational order data (`orders.lifting_cost`), excluded from every
contract amount, order total, average, ranking, chart, drilldown and CSV export.
Services contracts contain delivery and assembly only. A lifting-only order
retains its order count with zero financial value. The service breakdown omits
lifting; `serviceKind=lifting` returns 400. Reconciliation compares stored contract
and service-line totals without additional subtraction.

Migration `202611090001_informational_order_lifting` preserves lifting values on
orders, removes their service lines, reduces affected contract totals and
invalidates affected issued documents. Historical receipts remain unchanged;
excess paid amounts become overpayments, while outstanding balances use the
reduced contract prices. No payment allocation to lifting is invented.

## Metric and scope definitions

The [metric dictionary](proposals/company-analytics.md#metric-contract) defines
the implemented overview calculations and future detailed metrics. The shared
defaults are:

- Orders: current contract amounts grouped by editable business `orderDate`.
  One order may have multiple contracts. Generated PDFs do not imply signed
  sales, fulfillment or revenue recognition.
- Payments: recorded receipts grouped independently by `receivedAt`
  within Moscow day boundaries, including older orders.
- Current exposure: today's balances across all order dates, filtered by
  showroom/creator. Only scheduled installment items establish dated overdue
  amounts. Ordinary balances have no stored final due date.
- Comparisons: immediately preceding equal-length days or the same start/end
  dates in the prior year. February 29 maps to February 28 in a non-leap year;
  consequently year comparisons may have unequal day counts. Resolved dates
  must remain visible. Year-comparison chart buckets align by calendar date,
  count each comparison day exactly once and show the actual compared interval.
  An extra comparison leap day joins February 28; a current leap day does not
  duplicate the prior February 28. Period endpoints retain their clamped
  counterparts. Previous-period charts retain ordinal-day alignment.
  An out-of-range comparison before year 0001 is rejected.
- Dates use `Europe/Moscow`; display uses Russian and `ru-RU`. PostgreSQL sums
  stored Decimal amounts; backend averages use a local Decimal
  context with 40-digit precision. Analytics display/aggregation uses integer
  kopecks without the per-contract input limit of the order form. Only chart
  coordinates and compact visual labels convert amounts to floating point;
  exact tooltips, tables and totals retain the original precision.
- Showroom/customer links and current amounts may be edited, so historical
  totals can change. No audited historical reporting is promised.

Independent fact sets are counted separately to avoid multiplying orders or
contracts by their payments. Contract totals are aggregated per order before
showroom/day grouping. Payment totals and schedule allocations are aggregated
separately, including advance allocations. Loading, empty, retry and stale-refetch
states preserve scope and do not disguise request failures as zeros.

## Historical verification evidence

The sections below record earlier contracts and observations. Removed endpoint
and metadata references describe those historical checks, not the current API.

### Read-only coverage findings: 5 November 2026

The inspected target was the existing **local Docker CRM database** published
on `127.0.0.1:15432`, database `promebel`, using its configured application
connection. These findings describe that local dataset, not necessarily the
company's complete production records. No environment/connection file was
created or changed.

Inspection used `BEGIN READ ONLY`, bounded SELECTs and `ROLLBACK`, with a
10-second statement timeout. It executed the actual foundation query directly
over the entire stored order-date span for inspection; the public API retains
its 366-day limit. Only aggregate counts were output, without customer data,
employee names, payment-method text or secrets.

| Observation                                                       | Result                            |
| ----------------------------------------------------------------- | --------------------------------- |
| Stored order-date span                                            | 26 October 2025 – 30 October 2026 |
| Orders                                                            | 64                                |
| Showrooms                                                         | 4 total, 3 active                 |
| Employee records                                                  | 7                                 |
| Orders without showroom/customer                                  | 0 / 0                             |
| Installment plans / plans without schedule                        | 13 / **9**                        |
| Service-total mismatches                                          | 0                                 |
| Mattress contracts without details                                | 0                                 |
| Zero-valued contracts                                             | 0                                 |
| Payment records dated within that inspected span / missing method | 120 / 0                           |
| Distinct nonblank payment-method values, all payment dates        | 5                                 |

The key coverage gap is missing schedules for 9 of 13 installment plans.
Subsequent overdue/scheduled-receipt widgets must disclose this and exclude
undated plans from date-based calculations. This stage does not generate or
backfill schedules. Four stored showrooms do not represent the stated 10+
business locations unless management confirms this dataset is complete.

Current contracts require a non-null amount. Earlier order models allowed
unknown prices, while the hardening migration required a non-null price and
the aggregate migration copied it to contracts. The current model has no
independent missing-price flag. Consequently zero values
and the absence of a furniture contract cannot reliably establish a missing
historical price. A missing-price count is deliberately not exposed.

Remaining business confirmations: whether all actual receipts are
entered in CRM, whether order creators are the desired management attribution,
whether the local data reflects production, and whether the five payment-method
values need normalization. The report does not establish these from counts.

## Verification boundaries

Backend coverage extends the existing non-database `statistics.test.cjs` suite:
real Nest validation/guards with in-memory Prisma results, Moscow defaults,
comparisons, leap days, ID/date bounds and absence of sensitive response data.
It does not prove PostgreSQL row semantics through synthetic database fixtures.

Browser coverage is in `tests/ui/analytics.spec.ts`, using strict in-memory API
fixtures for desktop/mobile, URL/draft/apply/reset/history behavior,
archive/unknown selections, loading/error/retry/empty/stale states and designer
route denial. It also checks custom date selection and the calendar popup's
viewport bounds. On phones, the two calendar panels stack in a scrollable
popup; both months remain available. The shared navigation change requires full `make verify` plus
visual inspection of affected screenshots. Backend checks use
`make verify SCOPE=backend`.

No schema, index, relationship, data, configuration or database-backed write
rule changes are introduced. Demo reset's representative contracts, schedules,
payments and showroom links were inspected; no deletion-order or fixture change
is required. Database-writing verification scopes and destructive resets have
not been authorized by this UI/API request.

### Observed stage 1 verification

- `pnpm api:generate`: passed; generated OpenAPI/client diffs inspected.
- `make verify SCOPE=backend`: generated Prisma without a connection and built
  successfully; sandbox loopback restrictions initially blocked HTTP tests.
  `node scripts/verify-backend.mjs --skip-build` in an allowed execution context
  then passed all 12 non-database tests using current compiled output.
- `make verify` in an allowed execution context: frontend/UI type checks,
  formatting, lint and 26 tooling cases passed. The 196-case browser run
  completed with two new analytics option-selector failures; the remaining
  194 cases passed. The selectors were corrected and analytics changes were
  verified with focused runs rather than repeating unaffected suites.
- Final `pnpm test:ui tests/ui/analytics.spec.ts`: **10/10 passed**, covering
  desktop and mobile, including the subsequently added calendar cases. Earlier
  focused failures during test development were investigated using traces and
  temporary diagnostics; diagnostics were removed. Explicit selection-state
  assertions are retained around draft interactions.
- Final scoped frontend/UI type checks, ESLint and Prettier: passed.
  Repository-wide `pnpm lint`, backend/document formatting and
  `git diff --check` also passed.
- Desktop/mobile screenshots listed in `test-results/ui/artifacts.md` were
  inspected for page layout, long names, drawer controls, calendar clipping,
  applied filters and error/empty states. The mobile calendar overflow found
  during review was corrected with analytics-scoped styles.
- Read-only local coverage inspection succeeded as described above. No
  database-writing integration scope, migration, reset or deployment ran.

### Observed stage 2 verification

- `pnpm api:generate`: passed; additive overview/details OpenAPI and generated
  frontend contracts inspected.
- Backend build and `node scripts/verify-backend.mjs --skip-build`: passed,
  including the extended statistics suite for exact aggregate money,
  comparisons, authorization, validation and paginated details.
- `make verify GREP="company analytics"`: static checks and tooling passed.
  Initial browser failures exposed keyboard-focus and test-selector issues;
  these were corrected. The complete focused rerun,
  `pnpm test:ui --grep "company analytics"`, passed **20/20** desktop/mobile cases.
  A final keyboard-tooltip clipping/overlap correction was verified with
  `pnpm test:ui --grep 'company analytics.*opens scoped details'`: **2/2 passed**,
  with the updated desktop/mobile chart screenshots visually inspected.
- Repository lint, frontend/UI-fixture type checks, scoped formatting and
  `git diff --check`: passed. Desktop/mobile overview, detail drawers, empty/error
  states and keyboard chart tooltip screenshots were visually inspected.
- Read-only local PostgreSQL inspection executed the actual compiled queries
  inside `BEGIN READ ONLY` / `ROLLBACK`, without modifying records. For October
  2026 it observed 7 orders totaling 2,476,994.91 RUB, and 16 payment records
  totaling 1,052,150.00 RUB; overview and detail sums agreed. Current positive
  balances totaled 4,919,994.91 RUB across 85 contracts. Nine of 13 installment
  plans lacked schedules; this limitation is disclosed in the interface.
- This local observation does not replace synthetic PostgreSQL integration
  coverage or establish production completeness. Database-writing checks,
  migrations, resets and deployment were not run. Schema and stored data are
  unchanged; demo-reset records and deletion order required no changes.

### Observed stage 3 verification

- `pnpm api:generate`: passed after source changes. Generated OpenAPI/client
  types include the additive `team` endpoint and response schemas; existing
  published schemas are unchanged. Shared order-metric/day presenters preserve
  overview behavior.
- `node scripts/verify-backend.mjs --skip-build`: **14/14 passed** against current
  compiled output. The added in-memory HTTP case covers anonymous/designer
  denial, admin access, invalid selections/parameters, exact large amounts,
  half-up averages, no comparison, zero activity and zero-filled days.
- `make verify GREP="company analytics"`: final **26/26 browser cases passed**
  on desktop/mobile; frontend and UI-fixture types, lint, formatting and tooling
  passed. Initial failures were outdated navigation and hidden measurement-row
  selectors; corrected selectors retain the behavior assertions.
- New UI cases cover creator pagination/search, showroom sorting, multi-showroom
  plus creator scope, filter-preserving tab/history navigation, showroom charts,
  scoped creator/order lists, errors/retry and zero activity. An explicit page-
  width assertion verifies the corrected mobile overflow.
- After final mobile table guidance and pagination refinements,
  `make verify GREP="company analytics team"` passed all static safeguards and
  **6/6** new desktop/mobile cases. Desktop/mobile tab, empty state, showroom
  chart, creator drilldown and order-list screenshots were inspected for layout,
  Russian labels, long names, zero values and control visibility.
  The final full-width showroom-chart CSS correction passed the affected
  `company analytics team reconciles` desktop/mobile cases (**2/2**); the
  corrected chart screenshots were inspected.
- Read-only local Docker CRM inspection used the actual compiled SQL inside
  `BEGIN READ ONLY` / `ROLLBACK`. October 2026 totals were 7 orders /
  2,476,994.91 RUB; the preceding comparison was 5 / 1,207,125.00 RUB. Showroom
  and creator counts/amounts reconciled to both summaries. Four showrooms and
  seven creators included one/four zero-activity entries. Single-showroom
  drilldowns, comparison disabled, unassigned scope and an empty current period
  also reconciled. This inspection caught and verified the fix for a scalar
  subquery cardinality error when comparison was disabled.
- These are local observations and mock-based HTTP/browser checks, not synthetic
  PostgreSQL integration or production-volume performance evidence. No database-
  writing test scope, migration, reset, schema/data/configuration change or
  deployment ran. Demo-reset's creator/showroom references and deletion order
  were inspected and require no changes for these read-only aggregates.

### Observed stage 4 verification (historical)

These observations predate payment reversal removal. Their refund scenarios
are retained as historical evidence, not as current functionality or coverage.

- `pnpm api:generate`: passed, including the backend build. Additive finance
  endpoints and generated response/query schemas were inspected; no previously
  published schemas were removed or changed.
- `node scripts/verify-backend.mjs --skip-build`: **15/15 passed** against current
  compiled output. New real-controller/in-memory cases verify both endpoints'
  session/admin guards, selection validation, invalid view/filter combinations,
  dates/pagination bounds, exact large receipts/refunds, negative net amounts,
  zero-filled days, comparison disabled and the 30-day date range.
- `make verify GREP="company analytics"`: static safeguards passed and the initial
  browser run passed **33/34** cases. The failing new mobile case detected an
  oversized chart control; its label was shortened. Existing overview/team
  cases passed in both viewports.
- Final `make verify GREP="company analytics payments"`: **8/8 passed**, including
  current totals versus ledger, receipt-only chart drilldowns, signed refunds,
  pagination, comparison and filter preservation, shared-order aging buckets,
  partial allocations, due today, selected future due dates, no-period-cash
  versus positive current debt, full contract history and error recovery.
  Frontend/UI types, lint, formatting and tooling also passed.
- Desktop/mobile tab, ledger, aging, contract-history, empty and error screenshots
  were inspected. Review corrected a cramped mobile warning, reduced mobile
  pages to 10 records, and kept balance/history columns visible while wide
  schedule tables scroll. Negative-cash review caught a custom SVG rectangle
  with negative height; its geometry was normalized and the regression now
  asserts that the bar has a visible positive bounding height.
  `make verify GREP="company analytics payments reconcile"` then passed both
  viewports (**2/2**) and all static safeguards; the corrected negative bars
  were visually inspected. The stale local frontend development cache was
  cleared by restarting only its container; served modules were checked against
  current source. This was not a production deployment.
- Read-only local Docker CRM inspection executed actual compiled queries inside
  `BEGIN READ ONLY` / `ROLLBACK`. October receipts/net were 1,052,150.00 RUB
  across 16 payment records; comparison receipts/net were 813,000.00 RUB across
  11 records. Refunds were zero in both inspected periods. Current positive
  balances were 4,919,994.91 RUB / 85 contracts; upcoming remaining installments
  were 160,118.00 RUB / 3 items, with no overdue/due-today items in this dataset.
  Daily totals, all ledger/current detail totals, aging sums, no comparison,
  refund-only totals and unassigned-showroom scope reconciled. The missing
  schedule warning remained 9 of 13 plans.
- The local observation has no nonzero overdue/refund examples. Nonzero aging,
  partial/advance allocations and reversals are represented in in-memory
  coverage; PostgreSQL constraints and synthetic allocation scenarios were not
  reverified with write fixtures. No database-writing scope, migration, reset,
  schema/data/configuration change or production deployment ran. Demo-reset's
  representative schedules/allocations and deletion order were inspected and
  require no changes for this read-only stage.

### Observed stage 5 verification

- `pnpm api:generate`: passed, including the backend build. New composition and
  buyer schemas/endpoints plus additive order-detail filters were inspected in
  OpenAPI and generated frontend types. Existing published schemas were not
  removed or changed.
- `node scripts/verify-backend.mjs --skip-build`: **16/16 passed** against current
  compiled output. The new in-memory HTTP case covers anonymous/designer denial,
  admin access, scope/filter validation, search and paging bounds, large exact
  amounts, half-up buyer/unit averages, signed service differences and unknown
  quantities/averages. Existing statistics cases passed with the additive filters.
- `make verify GREP="company analytics"`: **42/42 desktop/mobile cases passed**,
  alongside frontend/UI-fixture types, lint, formatting and tooling. New cases
  cover buyer pagination/search/type/segment filters; prior orders outside the
  selected showroom/creator; same-period repeat orders; service mismatches and
  nonzero uptake; category-only amounts; quantity versus contract count; missing
  series/details; scoped order lists; error recovery and empty data.
- After the primary-card label contrast correction,
  `make verify GREP="company analytics composition"` passed **8/8** new cases and
  all static safeguards. Desktop/mobile tab, cohort list, service breakdown,
  unknown quantity and empty-state screenshots were inspected. No horizontal
  page overflow was observed; wide data tables scroll within their containers.
- Read-only local Docker CRM inspection used actual compiled SELECTs inside
  `BEGIN READ ONLY` / `ROLLBACK`. October 2026 had 7 orders / 2,476,994.91 RUB
  and 6 distinct linked buyers, all with prior orders; comparison had 5 orders
  and 5 linked prior buyers. Mix values were furniture 2,206,899.00 RUB,
  mattresses 42,000.00 RUB and services 228,095.91 RUB. Service lines reconciled
  without differences; the single mattress contract had quantity 1. Buyer,
  service-category and series order-detail counts/amounts reconciled, including
  comparison disabled and unassigned-showroom scopes.
- The local sample has no first-buyer, legal-entity, missing-detail or service-
  mismatch examples in that period. Those scenarios are covered by in-memory
  fixtures; synthetic PostgreSQL constraints/data scenarios and production-volume
  performance were not verified. No database-writing scope, migration, reset,
  schema/data/configuration change or production deployment ran. Demo-reset's
  customer/service/mattress representatives and deletion order were inspected;
  no changes are required for these read-only calculations.

### Observed stage 6 verification

- `pnpm api:generate`: passed, including the backend build. All five CSV paths,
  binary `text/csv` responses, validation parameters and 422 responses were
  inspected in OpenAPI and the generated frontend schema.
- `node scripts/verify-backend.mjs --skip-build`: **19/19 passed**. New coverage
  verifies all five real-controller routes with in-memory query results,
  anonymous/designer denial, validation, pagination-independent complete results,
  the 10,000-row boundary, partial-result refusal, exact large/signed money,
  CSV escaping/formula safety, search/sorting and unknown quantities.
- `make verify GREP="company analytics"`: **48/48 desktop/mobile cases passed**,
  including frontend/UI-fixture types, lint, formatting and tooling. New download
  cases cover full results beyond pagination, applied filters versus drafts,
  local table sorting/search, all composition exports, errors, retries and empty
  controls. Browser downloads use protocol fixtures; actual CSV formatting is
  verified separately by backend tests.
- Desktop/mobile order/payment controls, composition headers and export-limit
  errors were visually inspected. Controls remain visible; mobile headers wrap
  and wide tables scroll internally. The local frontend development container
  was restarted after a stale served module was observed; the current export
  module was then confirmed. This was not a production deployment.
- Read-only inspection of the existing local Docker CRM used actual compiled
  service queries inside `BEGIN READ ONLY` / `ROLLBACK`, over
  2025-11-06–2026-11-05. Ten exports each used one SELECT and passed complete-row
  checks: 62 orders, 85 balance contracts, 119 ledger records, 3 upcoming items,
  35 buyers, 4 showrooms, 7 creators, 3 contract kinds, 4 service kinds and
  4 mattress series. Only counts/file metadata were logged; customer content was
  not printed or saved. This is not production-volume performance evidence.
- No database-writing checks, migration/reset, schema/data/configuration changes
  or production deployment ran. Existing demo-reset representatives and deletion
  order need no adjustment for these read-only exports.

### Review corrections: PRW-001 and PRW-002

- **PRW-001 fixed:** shared order/payment chart buckets now align year
  comparisons by calendar date, retaining every comparison day once. The
  actual comparison intervals remain visible. Previous-period alignment is
  unchanged. The chart props now carry the resolved comparison mode, including
  showroom analysis and payment-metric adapters.
- **PRW-002 fixed:** the employee «Салонов» sorter has the stable
  `showroomCount` key, so CSV requests preserve ascending/descending selection.
  Browser assertions verify both requests; the real backend CSV formatter is
  tested separately with showroom counts whose order differs from sales amount.
- The new actual-helper regression failed before the chart fix (the extra day's
  exact value was omitted). It now covers both leap-year directions, a range
  starting on February 29, day/week/month buckets, exact large/signed money,
  counts, calendar labels, complete date coverage, previous periods and no
  comparison.
- `make verify GREP="company analytics"` passed all static safeguards and
  **52/54** desktop/mobile cases. The two new browser cases initially counted an
  AntD measurement row; a focused rerun then exposed the test's incorrect payment
  table-control label. After correcting those locators,
  `pnpm test:ui --grep "company analytics year comparisons"` passed **2/2**.
  Thus all 54 selected cases passed across the initial and focused runs.
- `node scripts/verify-backend.mjs --skip-build` passed the **19-test**
  non-database allowlist against unchanged compiled backend source, including
  the extended CSV ordering assertions. No backend API/schema source changed.
- Desktop/mobile order/payment chart and tooltip/table screenshots were visually
  inspected, as was desktop employee sorting. Existing mobile table scrolling
  remains contained. `node scripts/ui-artifact-manifest.mjs` regenerated the
  focused screenshot manifest. The local development URL's served chart helper
  and payment adapter were confirmed current without restarting containers.
- No database command/check, schema/data/configuration change or production
  deployment was performed for these corrections.
