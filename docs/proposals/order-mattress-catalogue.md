# Catalogue mattress selection in orders

The user approved the schema change and disposable db/api/local verification
on 11 November 2026. Working-database migration/deployment is excluded.

The order form selects an active series, model, exact width/length combination
and cover. It displays the model description and fills a read-only retail price
in RUB. Quantity and contractual prepayment remain editable. Multiple mattress
contracts remain supported; legal-entity customers cannot add mattresses.

The server requires catalogueVariantId for every new line, resolves metadata
from active series/model/cover/variant records and checks the submitted expected
unit price using Decimal. A price change returns 409; an unavailable selection
returns 400. Both cases roll back the complete order transaction. Client-supplied
snapshot metadata never overrides catalogue values for a new selection.

The nullable catalogue_variant_id foreign key and model_name/model_description
snapshots extend mattress_contract_details. Old rows remain unchanged with NULL
new fields. Indexing the foreign key supports reference maintenance. Deleting a
variant clears only the reference. Updating or archiving catalogue entries does
not change agreed snapshots or prices. Existing linked lines retain the snapshot
unless explicitly replaced with another variant. Historical manual API lines
with an existing contract ID remain compatible; new manual lines are rejected.
The form shows historical characteristics read-only with a replacement action.

OpenAPI/types, order presenter, document renderer, UI fixture and tests consume
the new fields. Mattress PDFs include the saved model name alongside the series
using the existing template field; old PDFs/templates remain compatible. Demo
seed now represents both linked and historical mattress contracts; table/reset
mapping is unchanged. No existing migrations are rewritten.

Verification completed so far:

- Approved `make verify SCOPE=local` passed schema/migration agreement, nine
  historical migration tests, 64 API tests, non-database backend checks, both
  repeated demo reset/seed cycles, production frontend build and the real-backend
  browser workflow. The workflow selected a catalogue mattress and checked its
  stored variant link, model description, dimensions, cover and price.
- Approved `make verify SCOPE=api` passed 64 API tests and reset/seed checks,
  including the generated DOCX assertion for the saved model name and series.
- The catalogue integration tests cover missing/archived references, modified
  expected prices, authoritative server metadata, atomic rollback, snapshots
  after catalogue edits and variant deletion, and distinct models with equal
  series/size/cover/price remaining separate contracts.
- `pnpm test:ui --grep 'order mattress catalogue|order editing adds a mattress'`
  passed ten desktop/mobile catalogue-selection and compatibility cases after
  the final static list watcher change. Removing an earlier row retains the
  remaining cover, price and quantity.
- Full `make verify` passed all 304 desktop/mobile UI cases and its fixture/
  frontend typechecks, lint, formatting and tooling safeguards. Reviewed all
  eight new selection, empty-catalogue and historical-contract screenshots
  listed in `test-results/ui/artifacts.md`.
- Frontend typecheck, ESLint, formatting, tooling safeguards and final production
  frontend build passed. Desktop/mobile selection, price-conflict recovery,
  empty-catalogue and historical-contract screenshots were inspected; fields
  wrap and the scrollable modal retains accessible save/cancel actions.

Apply the migration before deploying this backend: order read/write queries now
include the new nullable snapshot columns. The migration uses normal ALTER TABLE
and index-creation locks. No working-database rollout has been executed.

All database execution used disposable PostgreSQL. The working CRM database was
not migrated or reset. No deployment or independent working-tree review ran.

## Review corrections: retained snapshots and disappearing choices

Resolved both findings from the 11 November working-tree review in the form
layer. Reselecting a saved catalogue variant restores its agreed characteristics
and price; an explicit «Оставить сохранённый матрас» action cancels replacement
without discarding quantity, prepayment or other order edits. Server snapshot
and catalogue-price enforcement are unchanged.

Successful catalogue refreshes reconcile unsaved series/model/size/cover choices.
Removed choices and their dependent request fields are cleared, invalid options
are never rendered as UUID labels, and form validation requires a currently
available combination. Quantities, prepayments, unrelated rows and saved
contract snapshots remain intact. Cached-data refresh failures preserve drafts.

Verification:

- Before the fix, `pnpm test:ui --grep 'restores agreed snapshots|clears archived'`
  reproduced all ten desktop/mobile regression failures: a new price replaced
  the agreed price, and removed selections retained their old prices.
- `make verify GREP='order mattress catalogue|order editing adds a mattress'`
  passed twenty cases and frontend/fixture typechecks, lint, formatting and
  tooling safeguards after the form fix.
- A further two desktop/mobile cases passed for readable archived snapshots and
  successful saving of a different active replacement. Fixture typecheck and
  scoped test lint passed after this added acceptance coverage.
- Four targeted cases passed again while capturing the replacement-cancel
  control and unavailable-choice validation in view. Reviewed all six listed
  desktop/mobile screenshots in `test-results/ui/artifacts.md`; Russian labels,
  errors and footer actions fit, and no raw UUID selections remain.

These corrections changed no API, database schema, migration, seed or server
rules. No database-dependent checks, deployment, full UI-suite rerun or fresh
independent working-tree review were performed for this isolated form fix.
