# Service-line storage cleanup proposal

Status: implemented and verified. Approved by the user on 8 November 2026,
including `make verify SCOPE=local` on disposable databases. Working-database
application is not authorized and has not been performed.

## Current behavior

Orders write three service lines: delivery, assembly and lifting. Each line
has quantity 1 and stores the same amount in `unit_price` and `line_total`.
The application does not write descriptions. Documents and analytics use
`line_total`. The API cleanup removes unused service-line details from order
responses, so these storage fields no longer need response compatibility.

## Proposed scope

Remove only `ServiceContractLine.description`, `quantity` and `unitPrice`
from Prisma and their `service_contract_lines` columns. Retain `line_total`,
IDs, relationships and service kinds, including legacy `other` values. Retain
all other models, contract timestamps and indexes.

Create a new migration; do not alter historical migrations. In one transaction,
lock `service_contract_lines` against concurrent writes and refuse the migration
if any row has a non-null description, quantity other than 1, or a unit price
different from its line total. The migration must not clear, normalize or
discard such values to make the checks pass. Existing-data verification is
pending: this workspace has no configured database connection.

After those checks, remove the three columns and their dependent checks. Keep
an explicit check that `line_total` is nonnegative and is not numeric NaN.
Preserve every row, line total, relationship and other table. No backfill is
needed. Column removal takes an exclusive table lock; coordinate applying the
migration with a backend restart. The migration must not run implicitly during
application builds or deployment.

Update order writes to store only line totals. Keep document generation and
analytics behavior unchanged. Do not reintroduce service-line details into
order responses.

## Consumers and verification

Update service-line records in `apps/backend/src/scripts/demo-reset.ts`;
retain mattress quantities and unit prices. No table or relationship is
removed, so the reset deletion order stays unchanged. Update affected fixtures,
migration checks and schema/history documentation. Inspect generated Prisma
changes and retain the reduced OpenAPI contract.

Before database execution, generate Prisma, typecheck and build the backend,
run lint and tooling workflow tests. Verify both successful migration and
refusal with incompatible service-line data. Confirm preserved rows and totals,
compatible order responses, document paths and analytics queries.

The approved verification is `make verify SCOPE=local` on disposable databases. This
applies migrations, exercises database/API/browser paths, and runs demo reset
twice to check replacement of a populated database. This verification does not
authorize applying the migration to a working or production database.

No storage or performance improvement is quantified. Index removal requires
separate usage statistics and query-plan evidence and is outside this scope.

## Verification completed on 8 November 2026

- `make db ACTION=generate`, `pnpm api:generate`, backend build, strict backend
  typecheck with unused-symbol checks, `pnpm lint`, and
  `node --test tests/tooling/workflow.test.mjs` passed.
- `make verify SCOPE=local` passed on temporary PostgreSQL databases
  `promebel_test` and `schema_document_test`: schema agreement, all five
  migration tests, 56 database-backed API checks, two populated demo resets
  with application-read verification, frontend production build, and the
  real-backend employee-role/order E2E case. The temporary cluster was removed.
- `make verify` passed all static/tooling checks and 241 of 248 browser cases.
  Two order cases in each viewport still expected retired API fields/messages;
  their fixtures were corrected. Missing trace-file failures occurred while
  the E2E runner cleared the overlapping report directory. The remaining
  employee-creation failure could not be classified from its lost report.
- The following sequential rerun passed all 14 desktop/mobile cases, including
  every previously failed case and the final visual-review cases. The unchanged
  employee-creation case passed in both viewports without an application fix.

```sh
pnpm test:ui --grep 'company analytics foundation preserves filters|orders page marks installment order numbers|editing preserves values on errors and refreshes the computed total|order date and production days remain editable and lifting is separate from services|clients empty state and Russian load error recover without backend data|stale customer edits are rejected without losing form values|admin creates admin with Russian role labels'
```

UI-fixture typecheck, targeted ESLint and formatting checks passed after the
fixture corrections. `node scripts/ui-artifact-manifest.mjs` lists the final
screenshots in `test-results/ui/artifacts.md`. Desktop and mobile analytics,
filters and expanded orders were visually inspected; the mobile date/cost form
was also inspected. Russian labels, controls and layout remained intact;
installment tables retain their intentional horizontal scrolling on phones.

The working database's legacy service-line values remain uninspected because
this workspace has no configured connection. Migration preconditions must
succeed on the eventual target. Contract audit timestamps, indexes, document
history and the legacy `other` service kind are retained. Applying this
migration and deploying the intentionally breaking API changes require a
coordinated backend/frontend update outside this verification scope.
