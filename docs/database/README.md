# CRM database schema

[schema.sql](schema.sql) is the standalone PostgreSQL creation document for the first iteration. It creates `users`, `sessions`, `customers` and `orders`, their constraints, relationship indexes and database comments. It is intended for PostgreSQL 17 or later and an empty database.

The application manages the current schema through [Prisma](../../apps/backend/prisma/schema.prisma) and committed migrations. The standalone SQL is the initial baseline, before the orders feature. Prefer `pnpm db:deploy --allow-database-changes` to apply all committed migrations. Orders now have list/create/edit APIs and admin-only deletion; see [orders](../orders.md).

Migration `202610110003_order_contracts` introduces the order/contract aggregate. It preserves legacy order columns during a compatibility period, derives a unique base order number, backfills each historical order into separate furniture and `/У` services contracts, and adds mattress details, installment plans, contract-specific payments, and document metadata. It does not infer historical received payments. See the [approved aggregate design](../proposals/order-contract-aggregate.md).

Миграция `202610100001_order_fields_removal` согласована и применена к рабочей базе 10.10.2026. Она удаляет `orders.status`, `tech_id`, `designer_id`, `installation_at` и связанные ограничения/индексы; остальные данные сохраняются. См. [результат и резервную копию](../proposals/order-fields-removal.md). Добавление необязательных адреса, этажа и лифта в `customers` [согласовано отдельно](../proposals/customer-delivery-details.md); текущие записи сохраняют NULL в новых полях.

## Standalone creation alternative

Согласованная миграция `202610100003_order_date_lifting_customer_passport` добавляет дату оформления заказа (`DATE`, значение по умолчанию — текущая дата по Москве), отдельный подъём (`NUMERIC(12,2)`, 0 для старых заказов) и необязательные паспортные поля клиента (`VARCHAR(32)`/`VARCHAR(255)`, NULL у прежних клиентов). Историческая дата оформления берётся из `created_at` по Москве. См. [предложение и результаты](../proposals/order-date-lifting-customer-passport.md).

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
pnpm db:deploy --allow-database-changes
```

Do this only after verifying that the database matches the initial migration. An older version of this script needs an actual migration, including decisions about emails and credentials for existing users. Do not simply mark a mismatched database as migrated.

The orders migration makes `customer_id` nullable so customer selection remains optional. Existing customer links and delivery/assembly prices are retained. The details migration removes `services_cost` after backup, and adds a unique contract-number index. The editing migration adds a nonnegative `version` counter for optimistic concurrency control; each update increments it and rejects outdated versions. Migration `202610090004_employee_roles` expands `users_role_check` for senior technologists and claims managers, preserving every existing user and order. Services cost is calculated from delivery and assembly in API responses, without a stored services column. Migration `202610110002_database_hardening` supersedes the initial string-ID and nullable-order assumptions: current customer/order IDs are native UUIDs, contract number and product cost are required, installment calculations are constrained, and customers have optimistic concurrency metadata.

## Current decisions

Миграция `202610100004_factory_settings` добавляет единственную общую запись
настроек фабрики с тремя процентами `NUMERIC(5,2)` от 0 до 100, версией
и временем изменения. Проценты изначально NULL; остальные таблицы и данные
не изменяются. [Согласованный объём](../proposals/factory-settings.md),
[интерфейс и API](../settings.md).

Миграция `202610100007_factory_settings_lifting_percent` добавляет обязательный
`lifting_percent NUMERIC(5,2)` с ограничением 0–100. Для существующей общей
записи и новых значений по умолчанию используется `1.00`; заказы не изменяются.

| Area               | Decision                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User roles         | `admin`, `designer`, `technologist`, `senior_technologist`, `claims_manager` after the employee roles migration; named SQL check and [explicit permissions](../roles.md). |
| Authentication     | Users have a display name, unique normalized email and password hash. Plaintext passwords are never stored. No self-registration.                                         |
| First admin        | Created through `pnpm admin:create`; additional accounts are created by an authenticated admin.                                                                           |
| Sessions           | PostgreSQL-backed session table used internally by authentication; not exposed through CRUD.                                                                              |
| User IDs           | Preserve generated `BIGINT` IDs; explicit IDs are possible for imports.                                                                                                   |
| Order/customer IDs | Preserve application-supplied strings; no UUID assumption.                                                                                                                |
| Creation times     | `TIMESTAMPTZ NOT NULL DEFAULT now()` for all three business tables.                                                                                                       |
| Middle name        | Nullable; use `NULL` when absent.                                                                                                                                         |
| Installments       | Boolean, default `false`; nullable 2–8 month period, sum and monthly payment fields preserve historical rows as NULL.                                                     |
| Costs              | New orders require product/delivery/assembly prices as decimal strings; `NUMERIC(12,2)`, nonnegative, precision to kopecks. Legacy prices remain unknown (NULL).          |
| Contract           | `contract_number`, formerly `contract_id`; nullable until issued. Unique final contract number after applying the installment suffix /Р.                                  |
| Text validation    | Reject empty/space-only required text; optional middle names and contract numbers must be nonblank when supplied.                                                         |
| Relationships      | Index `orders.customer_id`; restrict deleting referenced customers. Employee assignments were removed.                                                                    |

The currency is a single application-wide agreement, not a separate column in this baseline. Examples use rubles, but SQL does not enforce currency. `NUMERIC(12,2)` permits amounts up to `9,999,999,999.99`. PostgreSQL rounds excess fractional digits; API validation should reject excess precision if rounding is unwanted.

When migrating integer costs later, establish whether old values represent major or minor units. For example, `125050` kopecks must become `1250.50` rubles rather than a direct numeric cast.

The original export describes a relationship between order number, contract number and a service-contract suffix `У`. That note is preserved in the SQL comments. Confirm its exact meaning before enforcing equality or uniqueness.

## Application responsibilities and extension

The backend normalizes login emails, validates inputs, hashes passwords and guards user-management endpoints. `users_role_check` is deliberately a text check rather than a PostgreSQL enum, allowing future role changes through an explicit constraint migration.

The create and edit APIs validate the selected customer. Orders have no status, employee assignment or installation scheduling fields after the approved removal migration. Order address (`TEXT`), floor (`INTEGER`) and elevator (`VARCHAR(20)`, checked against `none`, `freight`, `passenger`) are optional. Migration `202610100005_order_delivery_details` copies these values from each linked customer to its orders before removing the customer columns. Orders without customers retain NULL. Implementation and disposable checks are approved; the working database has not been migrated. Before live application, archive customer delivery details, including customers without orders. See [transfer scope](../proposals/order-delivery-details.md).

Normalize phone numbers without assuming uniqueness. Treat `TIMESTAMPTZ` values as instants and display them in the appropriate local timezone; the original timezone name is not retained.

Prisma BigInt IDs are serialized as strings in API responses. Use decimal-safe arithmetic for money. When importing explicit user IDs, synchronize the identity sequence before resuming generated IDs, or map external IDs separately.

Account editing, deactivation, update timestamps and audit history can be added when those features are implemented. Schema changes should use reviewed migrations rather than re-running this creation script.

## Verification

`pnpm verify:local --allow-database-changes` applies this SQL document and the Prisma migration to separate disposable PostgreSQL databases, then verifies authentication and role boundaries against the migrated database. The verifier removes its temporary database cluster afterward. See the root [README](../../README.md) for setup and test instructions.

For UI-only verification use `pnpm verify:ui`; database-dependent verification and maintenance require explicit user approval before passing `--allow-database-changes`. See [the scoped workflow](../workflow.md).
