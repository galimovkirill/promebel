# Migration history

This document preserves the operational record that remains useful after the
completed migration proposals were removed from the active documentation. The
committed SQL files under `apps/backend/prisma/migrations` remain the
authoritative migration definitions.

Applied to the working Docker database on 8 November 2026:
`202611080001_remove_payment_reversals`, `202611080002_service_line_cleanup`
and `202611080003_order_comment`. See the recovery record below. Disposable
schema/migration and API verification passed, including two demo resets.

The running working database was migrated and inspected on 28 October 2026.
Its Prisma ledger contained all 32 committed migrations through
`202610280001_russian_phone_format`, with no recorded rollback.

| Migration                                           | Applied         | Effect and recovery record                                                                                                                                                                                                 |
| --------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `202610090004_employee_roles`                       | 9 October 2026  | Added `senior_technologist` and `claims_manager`. Existing users were preserved. Backup: `backups/employee-roles-777d7h2a/database.dump`.                                                                                  |
| `202610100001_order_fields_removal`                 | 10 October 2026 | Removed order status, employee assignments and installation scheduling. Remaining data was verified. Backup and exported removed values: `backups/order-fields-removal-mzu98s2s/`.                                         |
| `202610100002_customer_delivery_details`            | 10 October 2026 | Added nullable customer delivery fields as an intermediate model. Backup: `backups/customer-delivery-details-6m5n7465/`.                                                                                                   |
| `202610100003_order_date_lifting_customer_passport` | 10 October 2026 | Added the Moscow order date, lifting cost and optional customer passport fields. Backup and manifest: `backups/order-date-lifting-passport-rs992we4/`.                                                                     |
| `202610100004_factory_settings`                     | 10 October 2026 | Added the singleton factory-settings record and optimistic versioning. Existing users, customers and orders were verified unchanged.                                                                                       |
| `202610100005_order_delivery_details`               | 10 October 2026 | Copied delivery fields from linked customers into orders and removed them from customers. The code, disposable verification and working database now agree on the order-owned model.                                       |
| `202610200001_remove_unused_schema_fields`          | 20 October 2026 | Dropped the unused user photo, payment showroom and contract-level template-version columns plus the unused furniture-details table. The migration deletes no user, payment or contract rows.                              |
| `202610200002_order_creator`                        | 20 October 2026 | Added the required immutable order creator. Existing orders are assigned to the lowest-ID existing employee; new orders record the authenticated creator.                                                                  |
| `202610200003_showrooms`                            | 20 October 2026 | Added the showroom directory and nullable order showroom relation. Existing orders remain unchanged with no showroom assigned.                                                                                             |
| `202610210001_order_attachments`                    | 21 October 2026 | Added order attachment metadata and uploader relations. Existing orders and users remain unchanged; file contents are stored separately under `storage/order-attachments`. Backup: `backups/pre-migrations-20261021.dump`. |
| `202610230001_remove_order_number`                  | 23 October 2026 | Removed the redundant `orders.number` column and its unique constraint. Orders retain their UUIDs and all contract-backed public numbers. Backup: `backups/promebel-20261023-140217.dump`.                                 |
| `202610270001_blacklist_entries`                    | 27 October 2026 | Added independent blacklist entries, optional customer links with `SET NULL`, immutable identity/order snapshots, creator audit fields and indexes used for customer/phone checks. Existing records were unchanged.        |
| `202610270002_blacklist_person_names`               | 28 October 2026 | Replaced the blacklist full-name column with required surname and first-name columns plus optional patronymic. Existing names were preserved by backfill. Backup: `backups/promebel-20261028-114816.dump`.                 |
| `202610280001_russian_phone_format`                 | 28 October 2026 | Canonicalized customer, showroom and blacklist phones as Russian E.164 `+7XXXXXXXXXX`, added format constraints and removed the redundant normalized-phone column. Backup: `backups/promebel-20261028-131512.dump`.        |
| `202610290001_installment_payment_schedule`         | Pending         | Adds first-payment dates, immutable schedule rows and auditable receipt/refund allocations. Existing installment plans remain unchanged and await explicit schedule generation.                                            |
| `202611040001_remove_employee_roles`                | Pending         | Converts retired employee roles to `designer`, preserves users and historical references, and restricts roles to `admin`/`designer`. Must be applied on each target database.                                              |
| `202611040002_blacklist_requests`                   | Pending         | Adds a separate approval queue, audit links and constraints; preserves all active blacklist entries without backfill.                                                                                                      |
| `202611060001_required_order_assignments`           | 7 November 2026 | Makes customer and showroom links mandatory; fills only missing links with clearly named fallback records and retains existing order aggregates and files.                                                                 |
| `202611080002_service_line_cleanup`                 | 8 November 2026 | Applied after explicitly approved backup, export and clearing of 159 legacy descriptions; all 192 line IDs, contract links, kinds and totals verified unchanged.                                                           |
| `202611080003_order_comment`                        | 8 November 2026 | Adds nullable order comment text; all 64 existing orders have NULL comments.                                                                                                                                               |

On 7 November 2026, the working Docker database `promebel` was backed up to
`backups/promebel-20261107-130302.dump`, then `make db ACTION=deploy` applied
`202611070001_order_delivery_range` together with the previously pending
`202611060001_required_order_assignments`. All 64 orders received provisional
delivery dates from order date +30 to +37 days; no invalid ranges or missing
assignments remained, and no fallback customer/showroom records were created.
Disposable `make verify SCOPE=db` passed migration/schema agreement, historical
preservation and range-constraint tests. `make verify SCOPE=api` passed 56 API
checks and two populated demo-reset/read-verification runs.

On 8 November 2026, migration deployment first completed payment-reversal
removal, then refused service-line cleanup because 159 of 192 service lines
contained nonempty descriptions. That cleanup transaction rolled back. With
explicit user approval, a full database backup was created at
`backups/promebel-20261108-230404.dump`; the archive listing was validated.
All 159 original rows with descriptions were exported to
`backups/service-line-recovery-20261108-230404/descriptions.json`, with a
snapshot of all service lines and SHA-256 manifest in the same directory.
A guarded transaction verified that the snapshot still matched and cleared
only those descriptions. Prisma marked the failed cleanup attempt rolled back;
the original migration SQL was not rewritten. `make deploy SCOPE=migrations`
then succeeded, applying service-line cleanup and order comments. Comparison
against the snapshot confirmed all 192 line IDs, contract links, kinds and
totals were unchanged; all 64 existing orders had NULL comments. PostgreSQL,
backend and frontend were healthy, and backend health returned HTTP 200.
No populated-data reset or authenticated browser mutation was performed on the
working database. The backup was inspected but not restored as part of this
recovery.

Other committed migrations add customer email, lifting and prepayment settings,
installment limits and calculations, UUID hardening, the order/contract
aggregate, legal entities, contract cleanup and documents, production duration,
and seller details. All creation and update timestamps remain unchanged. See the
migration SQL, [orders](../orders.md),
[settings](../settings.md), and the current
[contract aggregate design](../proposals/order-contract-aggregate.md).

Backups are intentionally gitignored and must not be treated as disposable
build artifacts. Their presence in a particular checkout is not guaranteed.

## Informational lifting (202611090001)

Approved migration `202611090001_informational_order_lifting` preserves lifting
prices in `orders.lifting_cost`, excludes them from service contracts and all
financial calculations, and invalidates affected issued documents. Historical
payments are preserved, including resulting overpayments. See the database
guide for guards and verification.

Local working-database rollout on 2026-11-09 used the validated archive
`backups/promebel-20261109-201444.dump` and `make deploy SCOPE=migrations`.
All 64 orders and 133 contracts remained. Lifting values totaling 103,693.99 ₽
were preserved separately; contract totals decreased from 13,354,844.91 ₽ to
13,251,150.92 ₽. All 121 payment rows, their 8,434,850.00 ₽ total and row fingerprint
were unchanged. There are 24 overpaid services contracts totaling 41,400.00 ₽,
and no lifting service lines. Disposable `make verify SCOPE=db` passed seven
migration cases; `make verify SCOPE=api` passed 61 integration tests and two demo
resets. The working database was not reset. Backend and frontend were healthy.

## Order mattress catalogue snapshots (202611110001)

`202611110001_order_mattress_catalogue` is pending working-database deployment.
It adds nullable variant linkage and model name/description snapshots to
mattress contract details, with an indexed foreign key using ON DELETE SET NULL.
Existing contracts, prices and payments remain unchanged and unlinked. No
historical catalogue mapping is inferred. The API resolves new selections from
the active catalogue inside the order transaction; saved snapshots survive
catalogue edits and deletion. Disposable verification is recorded in
[the implementation record](../proposals/order-mattress-catalogue.md).

## Contract-template variables (202611120001)

`202611120001_contract_template_variables` adds three tables for shared custom
variables, active template references and variable usage, plus nullable per-revision
JSONB snapshots. Historical rows keep NULL snapshots, and existing PDFs and DOCX
files are preserved. Unique keys, immutable key/type checks and restricted
usage foreign keys protect the variable catalog. The seven template types remain
fixed. Working-database deployment has not been requested. See the
[implementation design](../proposals/contract-template-variables.md).

## Template publication history (202611120002)

`202611120002_contract_template_history` is approved and verified on disposable
PostgreSQL; it has not been deployed to the working database. It adds `contract_template_revisions`, preserving
each currently managed template as the only known historical version. Unknown
authors, original filenames and comments remain NULL. Existing template state,
PDFs, custom values and document snapshots are unchanged. New publications append
history atomically with active state/usages. Publisher deletion clears the
nullable account link while retaining its name snapshot. See the
[UX implementation record](../proposals/contract-document-ux.md).

## Seller placeholder settings (202611150001)

`202611150001_seller_placeholder_settings` adds eight nullable company-detail
columns to the existing settings record. Existing settings get NULL; seller
snapshots, contracts and saved PDFs are preserved. The administrator configures
these values through the placeholder catalog. New revisions use configured
values with a fallback to legacy snapshots for unset details. Demo seeding now
includes all seller details and consistent snapshots. Disposable schema and API
verification passed, including two demo reset/seed cycles; this migration has
not been applied to the working database. See the
[approved scope and evidence](../proposals/placeholder-catalog.md).
