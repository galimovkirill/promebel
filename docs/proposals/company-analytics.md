# Company analytics: product and implementation plan

Status: implemented roadmap, 5 November 2026. Stages 1–6, including optional CSV
export, are implemented. See [the implementation and coverage report](../analytics.md).
No schema or stored-data changes were required.
Audience: business owners using the existing `admin` role.
All proposed interface copy is Russian. Technical discussion is English.

## Recommendation

Create `/analytics`, labelled «Аналитика», as a first-level navigation item
visible only to administrators. Keep the existing designer-only
«Моя статистика» page separate. The company page answers four questions:

1. How much business are we recording, and is it growing?
2. Which showrooms and order creators contribute to that result?
3. How much money has actually been recorded as received?
4. Which installment balances and data gaps need attention?

Start with one composed overview and three detailed views within the same page:
«Обзор», «Салоны и сотрудники», «Оплаты и рассрочки», «Клиенты и состав».
Ship the overview first; add each detailed view in a separate stage. Avoid a
single page containing every chart or a configurable widget builder.

The companion [visual concept](company-analytics-concept.svg) illustrates the
overview. Every number, showroom label and trend in that illustration is
synthetic. It is a static design concept, not a screenshot of a working page.

## Evidence and available data

The original assessment examined repository schema, business logic,
documentation and the current visual system. Stage 1 subsequently inspected
aggregate coverage in the local Docker database; the results and target limits
are recorded in [the coverage report](../analytics.md#read-only-coverage-findings-5-november-2026).
Production completeness and payment-entry discipline remain unconfirmed. The
business description supplies the city and 10+ showroom context.

| Area             | Stored facts                                                                                      | Useful analytics                                               | Interpretation limits                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Orders           | Business date, creation timestamp, immutable creator, optional customer/showroom, production days | Order volume, order value, average order amount, attribution   | Creator is creation audit, not an assigned responsible designer; no workflow status                                       |
| Contracts        | Furniture/mattress/services kind, amount, required prepayment, payment scheme, contract date      | Value mix, installment share, prepayment coverage              | An order may have several contracts; furniture contract is optional; generated PDF does not prove signature or completion |
| Payments         | Amount, receipt/refund direction, actual-entry date, recorder/recipient field, reversal link      | Recorded receipts, refunds, net receipts, outstanding balances | Manual CRM records, not proof of bank reconciliation; payment recorder is not the order creator                           |
| Installments     | Financed amount, term, dated schedule items, receipt/refund allocations                           | Current overdue balance, scheduled remaining receipts, aging   | Regular-contract final-payment deadlines are not modelled; a remaining balance alone is not overdue                       |
| Showrooms        | Code, name, address, active flag; optional order reference                                        | Showroom comparison, share, order trends                       | No rent, footfall, opening/closing history, staff roster or working shifts                                                |
| Customers        | Optional link from order, individual/legal-entity type, creation date                             | Linked buyers, first/repeat buyers, legal-entity share         | Customer registrations are not leads; duplicate customer records can distort repeat metrics                               |
| Mattress details | Series, dimensions, quantity, unit price                                                          | Mattress units and series mix                                  | Furniture has no equivalent product lines or bed/wardrobe category                                                        |
| Services         | Delivery/assembly/lifting/other lines, quantities, amounts                                        | Service value and uptake                                       | Service prices are customer charges, not company costs                                                                    |
| Documents        | Generated revisions, timestamps, snapshots                                                        | Operational document checks if later requested                 | Snapshots are not a complete financial audit trail; `issuedAt` is not a signed-contract status                            |
| Factory settings | Current percentages and seller details                                                            | Form defaults only                                             | Current percentages must not be used to reconstruct historical costs, margins or prepayments                              |

Source anchors:

- [Prisma schema](../../apps/backend/prisma/schema.prisma).
- [Existing personal statistics semantics](../my-statistics.md) and
  [statistics service](../../apps/backend/src/modules/statistics/statistics.service.ts).
- [Order and contract behavior](../orders.md),
  [order presenter](../../apps/backend/src/modules/orders/order.presenter.ts),
  [payments service](../../apps/backend/src/modules/payments/payments.service.ts).
- [Showroom history rules](../showrooms.md), [permissions](../roles.md),
  [existing visual tokens](../../apps/frontend/src/styles.css).

### What the first version must not claim

- Profit, margin, showroom profitability, production cost or designer commission:
  expenses, cost of goods and remuneration are absent.
- Sales conversion or funnel stages: no visits, inquiries, quotations, lead
  sources or lost opportunities are recorded.
- Beds versus wardrobes, furniture units, materials or best-selling furniture
  models: no structured furniture catalog/line items exist. Do not infer these
  from contract numbers, attachments or free text.
- Manufacturing utilization, late production/delivery or fulfillment duration:
  production days alone do not establish progress or actual completion dates.
- Cancellation rate: there is no cancellation event/status. A payment reversal
  is not a cancellation, and its refund count is not a return-of-goods count.
- Plan achievement, forecast revenue or bank-confirmed cash flow: no targets,
  forecasting model or reconciliation source exist.

Do not reserve prominent empty widgets for these unavailable metrics. Explain
future capabilities in documentation rather than filling the dashboard with
disabled controls.

## Metric contract

### Three different time bases

The interface must separate these explicitly:

- **Orders during the selected period:** filter `Order.orderDate`, consistent
  with personal statistics. Include the current amounts of all attached
  contracts. Do not filter out orders because no PDF or payment exists.
- **Payments during the selected period:** filter `ContractPayment.receivedAt`
  using Moscow calendar-day boundaries, independently of order date. A receipt
  for an older order belongs in the selected payment period.
- **Current payment exposure:** outstanding and overdue balances calculated
  now, across all order dates, restricted only by selected showroom/creator.
  Label these cards «На сегодня» and explain that the order-period filter does
  not restrict them. Do not present reconstructed historical balances in v1.

Showrooms and creators filter all relevant areas through the linked order.
View-specific filters stay inside their detailed view. A future payment-method
filter must not silently restrict order-value cards.

### Formulas and labels

| UI label                               | Definition                                                                                                                                                                                                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Сумма оформленных заказов»            | Sum of current `Contract.totalAmount` for orders whose `orderDate` falls within the period. Includes furniture, mattresses and services. This is order value, not recognized revenue                                                                            |
| «Оформлено заказов»                    | Count distinct order IDs within the period, including service-only and zero-value orders                                                                                                                                                                        |
| «Средний чек заказа»                   | Period order value / distinct order count. At zero orders show «—», with explanation «Нет заказов за период»                                                                                                                                                    |
| «Поступления»                          | Sum receipt amounts with payment date in period                                                                                                                                                                                                                 |
| «Возвраты платежей»                    | Sum refund amounts with payment date in period, displayed as a positive refund amount                                                                                                                                                                           |
| «Поступления за вычетом возвратов»     | Receipts minus refunds in period; may be negative. Do not also remove the original receipt because it has a reversal link                                                                                                                                       |
| «Остаток к оплате · на сегодня»        | Sum positive contract balances: `max(totalAmount − net recorded payments, 0)`, across selected showroom/creator and all dates. Surface negative contract balances separately as data exceptions; never net one customer's overpayment against another's balance |
| «Просрочка по рассрочкам · на сегодня» | Sum positive installment-item balances with `dueDate < Moscow today`, using receipt-minus-refund allocations. Today is due, not overdue. Count distinct affected orders alongside amount                                                                        |
| «По графику на 30 дней»                | Remaining installment-item amounts due from today through today + 29 calendar days. Excludes overdue items and regular-contract balances. Label as scheduled amounts, not expected or guaranteed cash                                                           |
| «Доля заказов с рассрочкой»            | Orders with an installment furniture contract / orders with any furniture contract in period. Show numerator and denominator                                                                                                                                    |
| «Доля заказов с матрасами»             | Orders containing at least one mattress contract / all orders in period. Show denominator; do not call this attachment conversion                                                                                                                               |
| «Клиенты с заказами»                   | Distinct non-null customer IDs linked to period orders. Show unlinked-order count separately                                                                                                                                                                    |
| «Повторные покупатели»                 | Period buyers with an order dated before period start / all linked period buyers. Same-period additional orders do not turn a first-time buyer into a returning buyer for this measure                                                                          |
| «Первичные покупатели»                 | Period buyers with no order dated before period start. Historical edits, duplicates and incomplete earlier data limit this measure                                                                                                                              |

For repeat customers, inspect all prior orders for the customer regardless of
the currently selected showroom/creator. The period buyer set still follows
the active filters. Avoid age, gender and neighborhood profiles from names,
passport information or unstructured addresses.

### Comparison rules

- Default to the current month through today, in `Europe/Moscow`.
- Offer «Этот месяц», «Прошлый месяц», «Квартал», «Год», «Свой период».
  Current quarter/year also stop at today.
- Default comparison is the immediately preceding equal-length calendar-day
  interval. Print both exact date ranges. Offer the same period last year and
  «Без сравнения». Define leap-day mapping explicitly during implementation.
- Show percentage and absolute changes; at a zero comparison value show
  «Нет базы для сравнения», not infinity or an invented 100% increase.
- Do not attach period-change badges to current-balance cards in v1.
- More refunds or overdue debt is unfavorable; a larger average order amount
  is a direction of change, not automatically evidence of better performance.
- Support at most 366 days per selected interval initially, matching the
  established statistics limit. A year-over-year comparison may read an older
  separate interval; it must not require a two-year daily payload.

### Precision, history and data quality

Perform money calculations with Decimal or integer kopecks. Return decimal
strings in the API. Convert only chart coordinates for rendering, while
preserving exact values for tooltips, tables and totals. Round derived averages
half-up to kopecks. Use `ru-RU`, RUB and Moscow time for display.

One order can contain several contracts, payments, schedule allocations and
service lines. Aggregate each fact set at its own grain before joining to
orders. Never sum contract totals over a direct contracts × payments join.

This is an operational dashboard of current CRM records. Changing order dates,
showrooms, amounts or customer links can change historical reports; deleting
orders without payments also changes totals. Orders with payment records are
protected from deletion. Historical showroom attribution uses the order's
current showroom reference, not the showroom assignment at the payment event.
Show «По текущим данным CRM» near methodology and export metadata.

Preserve «Без салона» in company totals and comparisons. Archived showrooms
with matching historical activity stay visible and receive an «Архив» label.
Show selectable archive/unknown groups; never silently drop them. A showroom
without orders can appear with zero, but do not infer that it was open for the
whole reporting period. Do not annualize or normalize by opening days.

Do not equate missing data with zero. First inspect historical migrations and
read-only data-quality aggregates to determine whether unknown legacy prices
can still be distinguished from genuine zero-valued contracts. If they cannot,
disclose that limitation instead of inventing an unknown-price count.

Show linked-customer coverage, unknown-showroom coverage and installment rows
without a usable persisted schedule. Missing schedules are excluded from
dated overdue/forward calculations with a visible coverage warning. Optional
fields are a coverage concern, not automatically invalid orders.

## Information architecture and visual design

### Overview: desktop composition

Use the existing top navigation and content shell. Give analytics a wide
workspace, capped around 1440 px. Within the page use a 12-column grid, 20–24 px
gaps, and a clear hierarchy instead of many equally prominent tiles.

1. **Header:** «Аналитика», subtitle «Заказы, поступления и работа салонов».
   Do not add a city/update-time/refresh block; it was removed by owner request.
   Keep calculation guidance available below the content.
2. **Filter strip:** date range, comparison, searchable multi-select
   «Все салоны» and «Все создатели заказов», plus «Сбросить». Selected values
   appear in the controls; do not duplicate them as tags beneath the filters.
   Keep the resolved comparison-period text. One «Применить» action prevents half-updated multi-filter
   results; save applied state in the URL.
3. **View navigation:** «Обзор», «Салоны и сотрудники»,
   «Оплаты и рассрочки», «Клиенты и состав».
4. **Four primary cards:** order value, number of orders, average order amount,
   net recorded receipts. First three carry period comparisons; the fourth
   exposes receipts and refunds in its supporting line. All four use the
   selected period, with a visible date-basis hint on the payments card.
5. **Main row, 8 + 4 columns:** wide order-value dynamics chart, beside a
   compact current-payment-exposure panel. The latter contains outstanding
   balance, installment overdue balance and next-30-day schedule balance;
   emphasize overdue only when positive.
6. **Second row, 8 + 4 columns:** showroom ranking by order value, beside a
   three-part value-mix donut with exact legend values.
7. **Action strip:** factual counts such as «Заказы без салона»,
   «Рассрочки с просрочкой», «Заказы без привязанного клиента». Clicking opens
   the matching detail list, with scope explained. Do not imply these groups
   are disjoint or add their counts together.
8. **Footer:** compact methodology/coverage notice and a detail-list action.

The page's visual direction is warm, restrained and furniture-oriented:
warm off-white canvas, white cards, forest-green primary marks, muted sage
secondary marks, amber for attention and terracotta for overdue/refunds.
Continue the existing `#174f46` brand color and `#f5f6f3` background. Use
14–16 px body labels, 30–36 px key values, tabular numerals, 14–16 px corner
radii, fine borders and minimal shadows. Avoid decorative furniture photos,
gradient chart fills, 3D charts, gauges, excessive icons and animated counters.

### Chart choices and behavior

| Visual                 | Design                                                                                      | Purpose and interaction                                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Order dynamics         | Vertical columns for selected-period value; dashed comparison line on same RUB axis         | Spot changes in recorded orders. Toggle «Сумма» / «Количество» rather than combining incompatible axes. Tooltip includes interval, count, amount and comparison dates                            |
| Recorded payments      | Separate detailed-view chart: receipts above zero, refunds below zero; net value in tooltip | Keep cash dates separate from order dates; no implied collection ratio between unrelated period cohorts                                                                                          |
| Showroom comparison    | Descending horizontal bars; amount, count and share labels                                  | Compare 10+ locations. Overview shows top 5 + «Все салоны»; detailed view shows every matching showroom including archive/unknown groups. Overview bars do not imply that top 5 account for 100% |
| Value mix              | One donut: «Мебель», «Матрасы», «Услуги»                                                    | A pie-style graphic is appropriate for three mutually exclusive monetary parts. Center displays total; legend shows amount and percent. Hide chart at zero total; keep a textual explanation     |
| Creator comparison     | Sortable table with small inline bars                                                       | Many employees are easier to compare in a table than a pie. Use creator attribution, not a performance score                                                                                     |
| Installment aging      | Horizontal columns: «1–7 дней», «8–30 дней», «31–60 дней», «61+ дней»                       | Bucket overdue schedule items by age, then sum their remaining balances. Distinct affected orders can overlap buckets; do not sum order counts                                                   |
| Scheduled installments | Daily/weekly columns over the next 30 days                                                  | Show scheduled remaining amounts and payable-order counts; overdue is a separate balance                                                                                                         |
| Buyers                 | Two-part bar + customer table                                                               | Show first/repeat linked buyers and coverage; no funnel graphic                                                                                                                                  |

Use the established day/week/month aggregation thresholds where practical:
up to 62 days daily, up to 183 days in seven-day intervals, otherwise calendar
months. Include empty dates. Tooltips name partial interval boundaries.
For comparison overlays, align by relative elapsed day, aggregate into matching
current-period buckets, and expose the actual comparison dates; do not align
unrelated calendar labels without explanation.

Charts support hover, focus and tap. Provide «Показать таблицу» for the
underlying data. Labels/patterns must communicate meaning without relying on
color. Selecting a chart mark opens a scoped detail list; keep filter state
and offer a clear back action. Do not silently apply cross-filters on hover.

### Detailed views

**«Салоны и сотрудники»**

- Showroom table: name/code, order count, order value, average order amount,
  company-value share and change against the comparison interval.
- Expand/select a showroom to see a time series and creator breakdown.
- Creator table: creator name, order count, order value, average order amount,
  number of showrooms represented in their period orders. Include all creators,
  including current administrators; do not silently exclude their orders from
  the company total. If displaying role, label it as the current role: role at
  the time of creation is not stored.
- Label the attribution «По создателю заказа». Current role changes must not
  retroactively reassign old orders. Do not rank designers by payment recorder,
  workload, conversion, profit or shift productivity.
- Current balances can be separate optional columns, explicitly «На сегодня».

**«Оплаты и рассрочки»**

- Receipt/refund dynamics and an auditable payment detail list.
- Current overdue installment aging, due-today amount and scheduled remaining
  payments for the next 30 days.
- Overdue list: contract/order, customer display name, showroom, due date,
  days overdue, scheduled amount, net allocated amount, remaining balance and
  link to payment history. Open the customer's existing details when needed;
  do not put passport or bank-account details on the dashboard.
- Prepayment shortfall can be added as a secondary operational list using
  stored required prepayment and actual payment rules; it is not an overdue
  debt indicator and needs explicit handling of financed-part allocations.
- Show «Способ не указан» if payment-method analysis is later added. First
  audit whether the free-text `method` values are consistent enough to group.

**«Клиенты и состав»**

- Linked buyers, first/repeat proportions, individual/legal-entity split and
  missing-customer coverage. Clarify these are current linked customer types.
- Furniture/mattress/services values; within services, delivery/assembly/
  lifting/other monetary split and nonzero-service uptake.
- Mattress series: units, amount and average unit price, using detail quantity
  rather than counting contracts as units. Display an unknown-series group
  if legacy details are absent. No bed/wardrobe chart in this release.
- Order-level metrics remain order-level when a category is selected. Define
  any category-specific denominator alongside its label.

### Mobile and interface states

- At tablet widths use two KPI cards per row; stack charts into one column.
- On narrow phones use one readable card per row; show essential filters and
  a «Фильтры» drawer with an applied-filter count. Preserve visible scope.
- Showroom bars keep full readable labels; move long detail tables into
  compact record lists or a labelled horizontally scrollable region.
- Fixed chart heights around 280–340 px, minimum 44 px touch controls,
  keyboard navigation, focus rings and reduced-motion support.
- Skeleton loading preserves layout. Empty data says «Нет заказов за период»
  and offers filter reset; zero payments is distinct from zero orders.
- Failed blocks show «Не удалось загрузить данные» and «Повторить».
  Preserve filters and successful blocks, but mark stale data with its last
  update time. Never render a fetch failure as zero or mix fresh/stale totals
  without a visible warning.
- Show totals and chart/table data from a coherent response snapshot per view.
  Late responses for earlier filter states must not overwrite current results.
- Optional CSV export follows after the core overview: exact applied filters,
  time bases, generated-at timestamp, precise money and Russian headers.
  Protect spreadsheet cells containing user-entered text from formula execution.

## Delivery plan

Each stage delivers a usable increment. Stages 1–5 are the core analytics
release; stage 6 is optional refinement. Future data expansion is a separate
roadmap, not a prerequisite for finishing the current-data dashboard.

| Stage | Scope                               | Deliverable                                                              | Dependency                 |
| ----- | ----------------------------------- | ------------------------------------------------------------------------ | -------------------------- |
| 1     | Shared foundation                   | Admin-only page shell, filters, metric definitions and coverage findings | Existing CRM               |
| 2     | «Обзор»                             | Company overview with summary charts and scoped detail lists             | Stage 1                    |
| 3     | «Салоны и сотрудники»               | Full showroom and creator comparisons                                    | Stages 1–2                 |
| 4     | «Оплаты и рассрочки»                | Cash analysis, installment aging and payment action lists                | Stages 1–2                 |
| 5     | «Клиенты и состав»                  | Buyer analysis and contract/service/mattress breakdowns                  | Stages 1–2                 |
| 6     | Optional cross-section improvements | CSV export and evidence-based usability/performance refinements          | Relevant sections complete |

Recommended delivery order is 1 → 2 → 3 → 4 → 5 → 6. After the overview,
stages 3–5 are independent in product scope and can be reprioritized; if payment
collection is the owner's main concern, deliver stage 4 before stage 3.
This dependency structure does not authorize parallel agent work.

### Stage 1. Shared foundation and data definitions

Confirm the semantics above with the owners before using the page for decisions.
Perform read-only coverage queries in an authorized environment: available
date span, showroom/customer linkage, legacy price semantics, schedule coverage,
payment-method values and consistency between contract totals and detail lines.
Do not print customer PII in analysis logs. Stage 1 completed read-only local
coverage inspection; see the linked report. Do not seed, reset, migrate or edit
production data for this step.

Build the shared `/analytics` shell, admin-only navigation/route/API access,
period/comparison/showroom/creator filter model, URL persistence, date/money
helpers and consistent loading/error/empty states. Add only the «Обзор» view
initially; introduce other view tabs when their sections are usable.

Deliverable: agreed metric dictionary, a short data-quality report and a
protected page foundation. This is preparation, not a finished analytics page.
Open business decisions: whether creators are a useful sales attribution proxy;
whether all receipts/refunds are entered consistently; whether the order-value
scope matches management's meaning of an оформленный заказ. The proposed v1
defaults are current CRM order records, creator attribution and recorded cash.

Completion criteria: dates, comparison semantics, creator attribution and known
coverage limits are explicit; designers cannot access the page or its API;
applied filter state survives refresh. Inspect the shell on desktop and phone.

### Stage 2. «Обзор» — first usable release

Build the overview shown in the visual concept:

- Four KPI cards: order value, order count, average order amount and net
  recorded receipts, with clearly labelled time bases and comparisons.
- Order dynamics with amount/count toggle and comparison overlay.
- Current exposure panel: remaining balance, overdue installments and the
  next 30 days of scheduled remaining installments.
- Top-five showroom bars and the furniture/mattress/services value-mix donut.
- Coverage indicators and scoped detail lists for the displayed metrics.

Deliverable: a useful company overview without needing the later sections.
Include a lightweight detail drawer/list in this stage where existing CRM
filters cannot express a chart selection. Do not display links to unimplemented
tabs. Later stages can extend these paths into full analytical views.

Completion criteria: cards, chart tables and detail lists reconcile; old-order
payments affect period cash correctly; unknown/archived showrooms remain in
totals; current balances are visibly independent of the order period; empty,
error and zero-baseline cases work. Inspect desktop and phone layouts.

#### Shared implementation boundaries for stages 1–5

Affected layers: statistics backend, DTO/OpenAPI/generated client types,
frontend analytics feature, permissions/navigation, fixtures and focused tests.
Reuse the existing React, Ant Design, TanStack Query and Recharts stack.

Proposed API: `GET /api/v1/statistics/company/overview` with validated period,
comparison mode and optional showroom/creator ID arrays. Return applied scope,
generation timestamp, methodology version, period metrics, comparison metrics,
time series, showroom overview, value mix, current exposure and coverage.
Expose current exposure's independent date scope in the response. Validate ID
array size and period length. No client-supplied role or user ID grants access.

Protect endpoint and page with the existing `admin` role; add no owner role.
Unauthenticated requests require login; authenticated designers receive 403 at
the API and cannot open the page directly. Keep `/statistics/me` and its
designer-only behavior compatible.

Use separate aggregate queries/CTEs to prevent monetary fan-out. Prefer a
coherent read snapshot for related metrics; assess transaction isolation during
implementation. Do not fetch all paginated orders into the browser to calculate
company totals. Avoid unbounded per-showroom queries.

No schema, data, database configuration or index change is proposed. Inspect
query plans and realistic volume before proposing indexes or materialized
summaries. Any protected database edits require a separate exact proposal and
explicit approval under project rules, including demo-reset review when relevant.

### Stage 3. «Салоны и сотрудники»

Extend the overview's showroom summary into a dedicated comparison view:

- All matching showrooms in a horizontal ranking and sortable table: order
  count, value, average order amount, company share and comparison changes.
- Showroom drilldown: its order dynamics, creators and matching orders.
- Creator table with order count, value, average order amount and represented
  showroom count, explicitly attributed «По создателю заказа».
- Unknown-showroom and archive groups, multi-selection and filter-preserving
  navigation back to the overview or an order record.

Deliverable: a complete view for comparing locations and recorded employee
contributions, without implying profitability or employee productivity.

Completion criteria: showroom amounts reconcile to company totals under the
same filters; creator rows include current administrators; current roles are
not presented as historical roles; long names, zero activity and detail-list
pagination work. Inspect rankings and tables on desktop and phone.

### Stage 4. «Оплаты и рассрочки»

Expand the overview's payment indicators into an operational finance view:

- Receipts/refunds dynamics by payment date and a paginated payment ledger.
- Current outstanding balances, due-today installments and overdue aging:
  1–7, 8–30, 31–60 and 61+ days.
- Scheduled remaining installments over the next 30 days.
- Overdue detail list with order/contract, customer name, showroom, due date,
  days overdue and remaining amount; links to existing payment history.
- Explicit coverage warnings for missing usable installment schedules.

Deliverable: a view that explains recorded cash and identifies installment
payments requiring attention. It does not claim bank reconciliation or a cash
forecast. Defer payment-method grouping and prepayment-shortfall analysis until
their specific data/rules are validated.

Completion criteria: receipts and cross-period reversals reconcile to payment
history; partial and advance allocations calculate correctly; due-today is not
overdue; ordinary balances are not labelled overdue; overdue order counts are
not summed across aging buckets. Inspect charts and action lists on both sizes.

### Stage 5. «Клиенты и состав»

Build the customer and order-composition view:

- Linked buyers, first/repeat buyer proportions and customer-link coverage.
- Individual/legal-entity split with clear denominators.
- Furniture/mattress/services value breakdown and service detail by
  delivery/assembly/lifting/other, including nonzero-service uptake.
- Mattress series table: quantity, amount and average unit price.
- Scoped customer/order detail lists and clear unknown-data groups.

Deliverable: a view explaining who buys and what recorded contracts contain.
It does not infer furniture categories, furniture units or sales conversion.

Completion criteria: repeat-buyer classification checks earlier orders across
all showrooms; missing customer links are disclosed; contract/service totals
reconcile; mattress units use quantities rather than contract counts; absent
legacy details are not treated as zero. Inspect desktop and phone presentation.

### Stage 6. Optional export and cross-section refinement

Implemented: full filtered CSV downloads for order/payment details, showrooms,
creators, buyers and composition tables; exact money, formula-safe text and
resolved scope metadata. Downloads have a 10,000-row limit with explicit refusal
instead of truncation. Mobile headers and export-error layouts were refined.
No query/index optimization was introduced without measured evidence.

Add CSV export for completed detail views, preserving applied filters, exact
money, time bases, generation timestamp and safe user-entered text. Refine
chart density, filter usability and query performance using observed issues
and realistic volume. Shared URL state already belongs to stage 1.

Deliverable: easier reuse of trusted analytics outside the CRM and targeted
improvements supported by evidence. No configurable widget builder is planned.

Completion criteria: exported rows match the visible filtered dataset; exports
are admin-only and protected from spreadsheet-formula injection. Any performance
change that needs an index or other protected database edit requires its own
approved scope. Core usability, accessibility and verification must be completed
in every preceding stage, not postponed until this optional stage.

#### Detail APIs and action paths across stages

Implement each section's server-paginated detail lists, sorting and
filter-preserving links alongside that section. Proposed endpoint family:
`/statistics/company/showrooms`, `/creators`, `/payments`, `/installments`,
`/customers` and `/details`. Final DTOs should be designed around visible views,
not one request per small widget. Protect every endpoint independently.

Reuse existing order/customer/payment actions. Add filters or a dedicated
analytics detail list only where the current order API cannot express the
required scope. Never navigate to an unfiltered list while implying it matches
the clicked chart. Export can follow once the detailed data is trustworthy.

### Separate roadmap: expand data for agreed management questions

Potential separate projects, each requiring its own model and migration scope:

- Furniture line items and product categories → beds/wardrobes and units.
- Leads, visits, opportunities and loss reasons → showroom conversion.
- Expenses, COGS and showroom operating costs → margin/profitability.
- Production/fulfillment events and actual dates → deadline performance.
- Targets by time/showroom and explicit employee attribution → plan attainment.
- Audited revisions or reporting snapshots → stable historical reporting.

Do not add these entities solely to populate more charts. Each needs an owner
for data entry, a clear event definition and a policy for incomplete history.

## Acceptance and verification plan

Implementation must use the applicable implementation strategy, API contract,
permission audit, test engineering, UI verification and change handoff skills.
The delivered foundation, overview, showroom/creator comparisons and verification boundaries are documented
in [Company analytics](../analytics.md). The vector concept illustrates the
design direction; the implementation also includes the subsequent owner-requested
filter/header refinements.

Core acceptance cases:

1. A multi-contract order counts once; contracts and cash are never duplicated
   by payment/service/schedule joins. Company and showroom totals reconcile,
   including unknown and archived showrooms. Value-mix parts equal total value.
2. An old order's current-period receipt affects cash, not current-period order
   count/value. A refund in another period is counted in its actual period;
   original receipt and refund are never removed and subtracted twice.
3. Zero baseline, no orders, no payments, zero-value/service-only orders and
   negative net receipts display honest labels and safe calculations.
4. Partial installment receipts, advance allocations and reversals yield the
   same balances as payment history. Due-today is not overdue; regular balances
   are not presented as scheduled overdue debt. Current exposure ignores the
   order date period and visibly says so.
5. Moscow midnight, year/leap boundaries and partial chart buckets are covered.
   Unknown creator roles/showroom links and linked-buyer coverage do not vanish.
6. Designers cannot read company statistics through navigation, direct routes,
   direct HTTP calls, detail endpoints or export. Designer personal statistics
   remain unchanged. Sensitive customer fields are absent from aggregate DTOs.
7. Filter changes, URL restoration, chart/table values and paginated drilldowns
   agree. Empty, error, stale, loading and missing-coverage states are covered.
8. Desktop and phone screenshots are visually inspected for label wrapping,
   filters, chart tooltips, long showroom names and detail lists. Keyboard/tap
   access and color-independent meaning are checked.

Run focused in-memory backend tests and static checks first. Use the project's
database-dependent `make verify SCOPE=api` / `SCOPE=db` only after explicit
approval for the corresponding scope; do not implicitly migrate through a
build/check. Select focused browser coverage under the UI guide and inspect
the desktop/mobile artifacts before delivering implementation.

No implementation estimates are asserted before data coverage and query costs
are known. The smallest useful release is the overview plus reliable detail
links, followed by the detailed investigative views.
