# CRM database schema

Migration `202611150001_seller_placeholder_settings` adds eight nullable seller
settings (INN/KPP, OGRN, BIK, bank accounts, bank name, legal address and phones)
to the existing singleton. Existing rows receive NULL; contracts, snapshots and
stored PDFs are untouched. Demo reset seeds representative seller values and
consistent contract snapshots. No table mapping or deletion-order change is
needed. Apply before starting the updated backend. Working-database deployment
is not requested; see the [approved scope](../proposals/placeholder-catalog.md).

Migration `202611120002_contract_template_history` is approved and verified on
disposable PostgreSQL; working-database deployment is not requested. It adds per-template immutable publication
records keyed by template ID/version, with file reference/hash, known publication
date, recording date, optional publisher/name snapshot, original filename,
comment and restoration-source version. It copies only current managed state;
no past author/version is inferred. State deletion is restricted, publisher
deletion uses SET NULL and retains the name snapshot. Demo maintenance includes
the new table and representative baseline/publication/restoration records.
Both database/API verification scopes passed, including two demo reset/seed
cycles. See the
[implementation and approval record](../proposals/contract-document-ux.md).

[schema.sql](schema.sql) is the standalone PostgreSQL creation document for the first iteration. It creates `users`, `sessions`, `customers` and `orders`, their constraints, relationship indexes and database comments. It is intended for PostgreSQL 17 or later and an empty database.

The application manages the current schema through [Prisma](../../apps/backend/prisma/schema.prisma) and committed migrations. The standalone SQL is the historical initial baseline, including the first provisional orders model but predating the current order APIs and contract aggregate. Prefer `make db ACTION=deploy` to apply all committed migrations. Orders now have list/create/edit APIs and admin-only deletion; see [orders](../orders.md).

Migration `202610110003_order_contracts` introduces the order/contract aggregate. It preserves legacy order columns during a compatibility period, derives a unique base order number, backfills each historical order into separate furniture and `/У` services contracts, and adds mattress details, installment plans, contract-specific payments, and document metadata. Migration `202610180001_order_contract_cleanup` verifies aggregate parity and removes the duplicated legacy order amounts. See the [approved aggregate design](../proposals/order-contract-aggregate.md).

Migration `202610230001_remove_order_number` removes the redundant
`orders.number` column and its unique constraint. Contract numbers are the sole
source of public numbering; every order continues to be identified internally
by its UUID and contains a required services contract. Existing orders,
contracts, payments and documents are preserved.

Migration `202610240001_remove_payment_note` removes the unused free-text
`contract_payments.note` column. Existing note text is discarded; payment and
refund amounts, dates, methods, purposes, recipients and reversal links remain
unchanged.

Migration `202610290001_installment_payment_schedule` adds the nullable first
payment date for legacy compatibility, immutable installment schedule rows and
auditable payment allocations. Existing orders and payments are preserved;
legacy installment plans remain without a schedule until an administrator or
designer generates one. Deferred database constraints verify schedule totals
and payment allocation integrity.

The working database migration ledger was inspected on 28 October 2026 and
contained all 32 committed migrations through
`202610280001_russian_phone_format`, with no recorded rollback. See the compact
[migration history](../history/migrations.md) for completed migration effects
and recovery records.

Migration `202611040001_remove_employee_roles` converts all users with retired
employee roles to `designer`, then restricts `users_role_check` to `admin` and
`designer` in one transaction. Existing admins/designers, user IDs, passwords,
and historical references are preserved. The converted accounts gain designer
permissions. No Prisma model or relationship changes are needed. Applied
historical migrations remain unchanged. Demo reset now creates one admin and
two designers. See [roles and rollout](../roles.md).

Migration `202611040002_blacklist_requests` adds an approval queue separately
from active blacklist entries. It preserves existing entries without backfill.
Requests retain person snapshots and creator/reviewer references; only approved
requests create active entries. Removing an entry keeps its request history.
Demo reset deletes requests before entries and seeds pending/approved/rejected
variants. See [blacklist](../blacklist.md) and the
[approved schema/transaction design](../proposals/blacklist-requests.md).

Migration `202611060001_required_order_assignments` makes `orders.customer_id`
and `orders.showroom_id` NOT NULL without changing their RESTRICT foreign keys
or indexes. It preserves all existing assignments and fills missing links with
a dedicated individual customer («Покупатель до миграции Не указан», phone
`+70000000000`) and active showroom («Салон до миграции», generated `MIG-` code).
Each fallback is created only if needed. Orders, contracts, payments, document
snapshots and stored files are retained. The migration takes an exclusive orders
table lock; apply it during a coordinated backend restart, before serving the
updated non-null response contract. Demo reset already assigns both links to
every order, including service-only orders; its deletion order is unchanged.

Migration `202611070001_order_delivery_range` adds required DATE columns
`orders.delivery_date_from` and `orders.delivery_date_to` and checks that the
end is not earlier than the start. Existing orders receive provisional dates
from order date +30 to +37 calendar days; other data is retained. The migration
updates all orders and takes a table lock, so coordinate application rollout.
No defaults are installed: new orders must supply both dates. Demo reset seeds
valid same-day and multi-day ranges; deletion order is unchanged.

Migration `202611080001_remove_payment_reversals` removes payment direction and
reversal links, their constraints and the direction enum. It preserves all
incoming payments and installment allocations. Under an exclusive payment-table
lock it refuses to proceed if any refund records exist; their treatment needs a
separate approved cleanup. Coordinate migration and backend restart. Demo reset
now generates incoming payments only. Historical migrations remain unchanged.

Migration `202611080002_service_line_cleanup` removes service-line descriptions,
quantities and unit prices, retaining line totals and all rows/relationships.
It locks the service-line table and refuses to run if any description is non-null,
any quantity differs from one, or any unit price differs from its total. It does
not discard incompatible legacy values. The remaining total is constrained to
be nonnegative and not numeric NaN. Apply during a coordinated backend restart.
Demo reset stores only service-line totals; mattress quantities/prices remain.
See the [approved scope](../proposals/service-line-cleanup.md).

Migration `202611080003_order_comment` adds nullable `orders.comment` (`TEXT`).
Existing rows retain all data and receive `NULL`; no backfill or default is
needed. Adding the column briefly requires an exclusive table lock. Demo reset
seeds both empty and multiline comments; its deletion order is unchanged.

Migration `202611080004_order_product_type` adds nullable
`orders.product_type` (`VARCHAR(20)`) checked against `cabinetFurniture` and
`bed`. Existing orders keep NULL until edited; no type is inferred and no data
is removed. The API requires an explicit type on creation and editing. Adding
the column/constraint briefly locks the orders table; apply before restarting
the updated backend. Demo reset seeds both types; deletion order is unchanged.

## Standalone creation alternative

Миграция `202610100003_order_date_lifting_customer_passport` добавляет дату оформления заказа (`DATE`, значение по умолчанию — текущая дата по Москве), отдельный подъём (`NUMERIC(12,2)`, 0 для старых заказов) и необязательные паспортные поля клиента (`VARCHAR(32)`/`VARCHAR(255)`, NULL у прежних клиентов). Историческая дата оформления берётся из `created_at` по Москве. См. [журнал миграций](../history/migrations.md).

With a PostgreSQL server already running and an account allowed to create databases, run from the project root:

```sh
createdb --host=localhost --username=postgres promebel
psql --host=localhost --username=postgres --dbname=promebel \
  --set=ON_ERROR_STOP=1 --file=docs/database/schema.sql
```

Adjust the host, username and database name. Use PostgreSQL's password prompt or local credential configuration. The script does not create application database credentials or grant access.

The SQL is wrapped in a transaction. Re-running it on an initialized database fails on existing objects; it does not overwrite tables. This is a creation script, not a migration from older exports or existing data.

If you used this exact current script and then adopt Prisma, record the initial migration as already applied before running later migrations:

```sh
pnpm --filter @promebel/backend exec prisma migrate resolve --applied 202610060001_initial
make db ACTION=deploy
```

Do this only after verifying that the database matches the initial migration. An older version of this script needs an actual migration, including decisions about emails and credentials for existing users. Do not simply mark a mismatched database as migrated.

The orders migration makes `customer_id` nullable so customer selection remains optional. Existing customer links and delivery/assembly prices are retained. The details migration removes `services_cost` after backup, and adds a unique contract-number index. The editing migration adds a nonnegative `version` counter for optimistic concurrency control; each update increments it and rejects outdated versions. Migration `202610090004_employee_roles` expands `users_role_check` for senior technologists and claims managers, preserving every existing user and order. Services cost is calculated from delivery and assembly in API responses, without a stored services column. Migration `202610110002_database_hardening` replaced the initial string IDs with native UUIDs and constrained the then-current furniture amounts and installment calculations. The later contract aggregate makes furniture optional and stores its product cost on the furniture contract; every order still has a required base contract number and a services contract.

## Current decisions

| Area               | Decision                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User roles         | `admin`, `designer`; see [permissions](../roles.md).                                                                                                                                              |
| Authentication     | Users have a generated `BIGINT` ID, normalized unique email, password hash and PostgreSQL-backed session. There is no self-registration.                                                          |
| Customer/order IDs | Native PostgreSQL UUIDs generated by the application.                                                                                                                                             |
| Customers          | Individual and legal-entity records with optimistic versioning. Delivery address, floor and elevator belong to orders, not customers.                                                             |
| Orders             | UUID identity, required immutable creator, required customer and showroom, order date, production duration, delivery details and optimistic version. Public numbering is derived from contracts.  |
| Contracts          | Furniture, mattress and services contracts are the source of truth for contractual numbers and amounts. Main and mandatory documents have independent immutable revision histories.               |
| Payments           | Incoming payments belong to individual contracts and retain the recording employee.                                                                                                               |
| Costs              | Decimal strings in the API and `NUMERIC(12,2)` in PostgreSQL. Services cost is derived from delivery plus assembly; lifting remains separate.                                                     |
| Installments       | Furniture-only, 2–8 months, with constrained financed amount, calendar schedule rows, payment allocations and locked terms after the first installment receipt.                                   |
| Factory settings   | Singleton record containing seller details, prepayment/assembly/lifting percentages, installment maximum, optimistic version and update time; see [settings](../settings.md).                     |
| Blacklist          | Independent historical person entries with optional customer linkage, identity/order snapshots, creator audit data and canonical-phone matching for new orders; see [blacklist](../blacklist.md). |

The currency is a single application-wide agreement, not a separate column in this baseline. Examples use rubles, but SQL does not enforce currency. `NUMERIC(12,2)` permits amounts up to `9,999,999,999.99`. PostgreSQL rounds excess fractional digits; API validation should reject excess precision if rounding is unwanted.

When migrating integer costs later, establish whether old values represent major or minor units. For example, `125050` kopecks must become `1250.50` rubles rather than a direct numeric cast.

The historical standalone baseline preserves original comments and provisional
fields so the migration chain can continue to verify their removal or
conversion. It is not a description of the current schema.

## Application responsibilities and extension

The backend normalizes login emails, validates inputs, hashes passwords and guards user-management endpoints. `users_role_check` is deliberately a text check rather than a PostgreSQL enum, allowing future role changes through an explicit constraint migration.

The create and edit APIs validate the selected customer. Orders have no status,
employee assignment or installation scheduling fields. Order address (`TEXT`),
floor (`INTEGER`) and elevator (`VARCHAR(20)`, checked against `none`, `freight`,
`passenger`) are optional. Migration `202610100005_order_delivery_details`
copied these values from each linked customer to its orders before removing the
customer columns and is applied in the working database. See the
[design record](../proposals/order-delivery-details.md).

Store Russian phone numbers without assuming uniqueness in canonical E.164
format `+7XXXXXXXXXX`. Format them as `+7 (XXX) XXX-XX-XX` in the interface.
Treat `TIMESTAMPTZ` values as instants and display them in the appropriate local
timezone; the original timezone name is not retained.

Prisma BigInt IDs are serialized as strings in API responses. Use decimal-safe arithmetic for money. When importing explicit user IDs, synchronize the identity sequence before resuming generated IDs, or map external IDs separately.

Account editing, deactivation, update timestamps and audit history can be added when those features are implemented. Schema changes should use reviewed migrations rather than re-running this creation script.

## Demo reset maintenance contract

[`demo-reset.ts`](../../apps/backend/src/scripts/demo-reset.ts) is part of the
database contract, not a one-off fixture. Any change to the Prisma schema,
committed migrations or database-backed business rules must review it in the
same pull request. This includes changes to tables, required or defaulted
columns, foreign keys, delete behavior, check/unique constraints, enums, user
roles, money calculations and snapshots stored as JSON.

For each affected change:

- Keep reset inside a transaction. The shared `database-maintenance.ts` helper
  truncates every Prisma application table together and restarts identities;
  update its exhaustive model-to-table map for new or renamed tables, but never
  delete or modify
  `_prisma_migrations`. Seed must lock all these tables and refuse any existing
  application records before writing.
- Populate every new required field and relationship with valid values. Keep
  contract totals, prepayments, installments, service-line totals, payment
  allocations and other derived values consistent with current database
  constraints and API behavior.
- Keep the data representative of supported behavior: every employee role,
  individual and legal-entity customers, active showrooms, optional furniture,
  services, mattresses, installments and incoming payments. Add a new variant
  when a migration introduces a materially different business path.
- Use dates relative to the Moscow calendar. Keep identifiers and contract
  numbers deterministic so failures are reproducible.
- Do not create document or attachment metadata without matching physical
  files. When storage behavior changes, explicitly decide and document whether
  the reset should remove or create files under `storage/`; a database
  transaction cannot roll filesystem changes back.
- Preserve the database approval guard, typed destructive confirmation for
  reset, empty-database requirement for seed and all-or-nothing transactions. Do not weaken these safeguards to simplify a
  migration.

A migration is not considered fully verified until the updated reset compiles
and a reset followed by seed successfully replaces an already populated database after all committed
migrations have been applied on a dedicated disposable stack or test stand.
Follow the exact checks and approval boundary in
[the database workflow](../workflow/database.md#demo-reset-maintenance-and-verification).

## Verification

`make verify SCOPE=local` applies this SQL document and the Prisma migration to separate disposable PostgreSQL databases, then verifies authentication and role boundaries against the migrated database. The verifier removes its temporary database cluster afterward. See the root [README](../../README.md) for setup and test instructions.

For UI-only verification use `make verify`; database-dependent verification and maintenance require explicit user approval before running the Make target. See [the database workflow](../workflow/database.md).

Migration `202611090001_informational_order_lifting` moves lifting prices from
service lines to nonnegative `orders.lifting_cost` (default zero), removes those
lines and prevents their recreation. It reduces services contract totals by the
preserved lifting prices, increments affected versions and clears issued flags.
Existing payments remain intact; excess receipts become overpayments. The
transaction locks affected tables and refuses mismatched totals or nonzero
legacy `other` services rather than discarding financial data. Demo reset seeds
informational lifting separately and creates delivery/assembly lines only.

Миграция `202611100001_mattress_catalogue` добавляет независимый каталог
матрасов: четыре таблицы серий, моделей, чехлов и точных размерных вариантов.
Она заполняет 3 серии, 14 моделей, 2 чехла и 504 варианта; прежние таблицы,
заказы и договоры не изменяются. Обновлены полное сопоставление таблиц reset
и демонстрационный seed с начальным каталогом и архивными примерами.
См. [каталог](../mattresses.md) и [согласованный проект](../proposals/mattress-catalogue.md).

Миграция `202611110001_order_mattress_catalogue` добавляет в
`mattress_contract_details` nullable-поля `catalogue_variant_id`, `model_name`
и `model_description`. Старые данные и суммы не меняются, ссылки не угадываются.
Внешний ключ с `ON DELETE SET NULL` сохраняет снимок при удалении варианта;
по ссылке добавлен индекс. Названия/описания и цена нового матраса разрешаются
сервером в той же serializable-транзакции, что и заказ. При изменении каталога
сохранённые снимки не обновляются. Seed содержит как связанные с каталогом,
так и исторические матрасные договоры. Состав таблиц и порядок reset не меняются.

## Contract-template variables (202611120001)

The approved additive migration `202611120001_contract_template_variables` adds
custom variables, active-template state and its variable dependencies. Keys and
types are immutable; active usage prevents variable deletion through a restricted
foreign key. The set of template identifiers stays fixed in code and a SQL check.
Existing uploaded DOCX files keep working through the legacy fallback until a
new candidate is explicitly activated.

A nullable JSONB object `contract_documents.variables_snapshot` records resolved
placeholder values for new revisions. Existing rows retain NULL; no historical
values are guessed and no PDFs, orders, payments or seller settings are changed.
The column addition requires a brief schema lock. Apply this migration before
running the updated backend. It does not move or modify files.

Demo reset covers the three new tables and seeds one custom setting for each
supported value type without creating fake active file references. Reset/seed
do not remove physical template files. See the
[design and approval scope](../proposals/contract-template-variables.md) and
[settings workflow](../settings.md#шаблоны-договоров).
