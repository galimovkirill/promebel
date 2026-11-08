# Remove payment reversals

The business records incoming payments only. Payment reversals and refunds are
not supported business processes and must be removed from the application.

## Acceptance criteria and implementation order

1. Remove the administrator reversal endpoint, its input DTO and service method.
   Verify that the retired route is unavailable to every role. Keep existing
   permissions for incoming payments and payment history.
2. After explicit database approval, remove `ContractPaymentDirection`,
   `ContractPayment.direction`, `reversesId`, `reverses` and `reversal`.
   Add a new migration dropping the direction and reversal-link columns, the
   reversal-shape constraint, reversal foreign key, unique key and enum.
   Do not rewrite historical migrations.
3. Preserve all existing payment rows and installment allocations. The migration
   must abort if any refund records exist, before changing the schema. Deleting
   refunds alone would restore the original receipts to paid totals; deciding
   how to handle such historical data requires a separate approved proposal.
   Apply the migration and restart the backend together during maintenance.
4. Simplify decimal payment and allocation sums to incoming payments. Remove
   reversal exclusions from prepayment and installment locking rules. Preserve
   Moscow payment-date boundaries and decimal-string money serialization.
5. Remove refund and net-after-refund metrics, direction filters and signed
   reversal rows from analytics, payment history and CSV exports. Retain incoming
   payment totals and drilldowns with Russian labels and `ru-RU` formatting.
6. Remove refund records from demo generation and simplify payment deletion
   order. Preserve representative incoming payments and installment allocations.
7. Synchronize backend DTOs, OpenAPI, generated frontend types, fixtures,
   regression coverage and current documentation. Historical migration records
   remain factual historical evidence.

## Verification

- Regenerate Prisma and API contracts sequentially; inspect generated diffs.
- Run backend typecheck/build, lint and tooling workflow tests.
- Run non-database backend HTTP tests, including retired-route rejection and
  incoming-payment totals; run affected analytics and order UI cases on desktop
  and mobile and inspect their screenshots.
- Subject to explicit approval, run `make verify SCOPE=db` and
  `make verify SCOPE=api` on disposable databases. The API scope performs two demo
  resets and verifies supported roles, sign-in, health, reads and representative
  payment/installment data after each reset.
- Verify migration preservation of incoming payments and refusal of a database
  containing reversals. Never migrate or reset the working database without
  separate authorization.

This is a coordinated breaking API/schema change. Old clients must reload after
deployment; removed fields and the retired route are not compatibility aliases.
Database edits and database-dependent verification remain approval-gated.

## Approved scope and database evidence

On 8 November 2026 the user approved the schema removal described above,
`make verify SCOPE=db`, `make verify SCOPE=api`, and two demo resets on disposable
test databases. No working-database migration or reset was approved or run.

- `make verify SCOPE=db` passed all 38 migrations, Prisma schema agreement and
  four migration regressions. The new regression verifies preservation of
  payment rows and allocations and refusal/rollback with an existing reversal.
- `make verify SCOPE=api` passed the 20 in-memory backend tests and 56
  database-backed API checks. Both demo resets and their sign-in/read checks
  passed on a disposable `promebel_test` database. After each reset, actual
  payment sums/counts reconciled with overview, payment summary and both detail
  APIs; current-balance/schedule lists and CSV also executed successfully.
- Applying this migration to the working database is a separate operation.
  Historical refund records there, if any, have not been inspected or changed.

UI verification selected 80 analytics/payment/installment cases across desktop
and mobile: 77 passed initially; a history-error fixture needed its contract ID
updated after refund removal, and one order-form case timed out. All four cases
in the focused two-viewport rerun passed. Analytics overview, payment card/chart,
ledger, detail and history screenshots were visually inspected on desktop and
mobile. Updated analytics layouts and Russian text were readable without
clipping. Final changed-file formatting passes; repository-wide formatting
still reports three pre-existing files in `.agents/reviews/`.
