# Mattress catalogue: implementation scope and database proposal

Status: the user explicitly approved this database scope and its disposable
verification in the root conversation on 10 November 2026. Working-database
deployment remains excluded.

## Delivery boundary

Implement catalogue administration as the standalone «Управление» → «Матрасы»
page (`/mattresses`),
manual editing and initial entry of the supplied price lists. No Excel import.
Order-form integration, order snapshot fields, contract-template changes and
restrictions on the existing manual order form belong to the subsequent stage.
This stage must not change historical orders or their editing behavior.

Confirmed requirements:

- Prices are retail RUB per mattress, not kopecks or prices for a quantity.
- Descriptions belong to models and do not depend on size or cover.
- Initial lengths are 1900, 1950 and 2000 mm, with equal prices for each
  model/width/cover across those three lengths.
- Initial widths are 800, 900, 1200, 1400, 1600 and 1800 mm.
- Initial covers are «Жаккард» and «Трикотаж».
- Subsequent order selection must use catalogue combinations and prices only;
  employees cannot override prices or enter custom dimensions.
- The confirmed correction for Privilege / 60-special direct / width 1400 /
  «Жаккард» is 46000.00 RUB, for all three lengths.

## Proposed new database objects

One additive migration creates four tables. Existing tables, columns, indexes,
constraints and data remain unchanged.

| Table / Prisma model                    | Fields                                                                                                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mattress_series` / `MattressSeries`    | `id UUID` primary key; `name VARCHAR(255)` required; `sort_order INTEGER` default 0; `is_active BOOLEAN` default true; `version INTEGER` default 0; `created_at`, `updated_at TIMESTAMPTZ`             |
| `mattress_models` / `MattressModel`     | Same identity, name, ordering, active, version and timestamp fields; required `series_id UUID`; required `description TEXT`                                                                            |
| `mattress_covers` / `MattressCover`     | Same identity, name, ordering, active, version and timestamp fields                                                                                                                                    |
| `mattress_variants` / `MattressVariant` | `id UUID` primary key; required `model_id UUID`, `cover_id UUID`; required `width_mm INTEGER`, `length_mm INTEGER`; required `unit_price NUMERIC(12,2)`; active, version and timestamp fields as above |

UUIDs are application-generated. All timestamps use the existing instant/UTC
conventions, with Russian presentation in the interface.

Constraints and indexes:

- Model → series and variant → model/cover foreign keys use RESTRICT deletion
  and NO ACTION updates. There are no hard-delete endpoints.
- Unique variant key `(model_id, width_mm, length_mm, cover_id)`, including
  archived variants. Restore the existing variant instead of duplicating it.
- Unique normalized series and cover names, and normalized model names within
  a series, using SQL indexes over trimmed lowercase names with explicit Cyrillic
  normalization (the existing repository pattern), including under locale C.
- Nonblank trimmed names and descriptions; names up to 255 characters and
  descriptions up to 5000 characters, validated in API and database.
- Dimensions from 1 to 10000 mm. Finite, strictly positive unit price, at most
  9999999999.99 RUB. API rejects more than two fractional digits before storage.
- Nonnegative versions and sort orders. Updating a record increments its
  version; the API checks the submitted version before mutation.
- Index model series references and variant cover references. The variant
  unique index already supports model-based lookup.
- Add ordering indexes `(sort_order, id)` for series/covers and
  `(series_id, sort_order, id)` for models.

An entry is selectable only when its series, model, cover and variant are all
active. Archiving a parent preserves descendant states; restoring the parent
does not restore individually archived descendants.

## Transactions and concurrency

Model metadata and its submitted variant matrix save in one transaction.
The model version is the revision token for the entire matrix. Every matrix
mutation increments it, including variant archive/restore. Two submissions
using the same model revision cannot both commit. Existing variant UUIDs are
preserved; omitted existing variants are archived rather than deleted.

Series and cover updates use their own version tokens. Validate identifiers,
duplicate combinations and money before writes. Roll back the whole operation
on a failed constraint or stale version; return a Russian 409 conflict message
for stale revisions. Reuse existing Prisma transaction/error conventions.

## Initial catalogue and existing-data effects

The migration inserts only the supplied catalogue: 3 series, 14 models,
2 covers and 504 variants, with deterministic UUIDs and explicit decimal
prices. It does not read, relabel or match historical mattress contracts.

| Series    | Models                                                       |
| --------- | ------------------------------------------------------------ |
| Optimal   | Clipper, Eldorado, Corvette, De Ville, Fleetwood             |
| Comfort   | Relax, Dream, Soft, Memory                                   |
| Privilege | Continental, Riviera, Mustang, 60-special, 60-special direct |

Verify every transcription against the supplied tables. Preserve source model
names and use the confirmed 46000.00 correction. The source price-list date is
9 January 2026; it is not an automatic future pricing schedule.

No existing application data is removed or backfilled. No existing order table
is altered. New tables and foreign keys do not require a rewrite of historical
order or contract tables. Apply the migration before starting the updated
backend. Failure rolls back the additive migration; do not rewrite applied
migrations or use a destructive rollback.

## API and interface

Add a mattress catalogue module with authenticated read endpoints, admin-only
management endpoints, session/CSRF protection and generated OpenAPI/types.
Reads never initialize or seed database records. Designer reads expose active
catalogue entries only; admins can request archived entries for management.

The admin page supports series/model search, active/archive filtering,
series/model/cover creation and editing, ordering, archive/restore and a model
price editor. Display width/length rows and cover columns, with bulk entry for
the three equal-priced initial lengths. Store explicit variants rather than
assuming every possible combination is offered. Missing cells are unavailable,
not zero-priced variants.

Use Russian labels/errors and existing money formatting conventions. Preserve
input after failed saves, provide explicit conflict reload, warn before leaving
unsaved changes, and provide a usable mobile presentation. Keep factory settings
fields and their saving behavior intact.

## Demo reset and maintenance

Update `database-maintenance.ts` with all four new Prisma models/tables. The
existing reset truncates the complete table set in one transaction; include the
new tables in that set and in the seed's empty-database guard.

Update `demo-reset.ts` to create series and covers before models, then variants.
Seed the same initial catalogue and representative archived entries with
distinct IDs. Preserve existing historical mattress contract fixtures, since
they intentionally have no catalogue foreign key in this stage.

Reset/seed remains destructive only when explicitly invoked on an approved
target. Do not run it against the working CRM as part of implementation.

## Verification proposal

Non-database checks: Prisma generation, backend/frontend typecheck and build,
lint, OpenAPI/type generation, tooling workflow tests, and focused in-memory
backend tests for validation, access, optimistic conflict handling and atomic
save orchestration. Browser tests cover admin editing, designer access denial,
error/input preservation, archive/restore and desktop/mobile visual review.

Request approval for `make verify SCOPE=db`, `make verify SCOPE=api` and
`make verify SCOPE=local`, using their disposable PostgreSQL targets only.
Extend their existing suites to check SQL constraints, all 504 initial
combinations/prices, historical-order preservation, concurrent matrix edits,
rollback, and the documented reset/seed two-run procedure. Scope approval must
include reset/seed verification only within those disposable targets.

No working-database migration, reset, seed, deployment or production write is
included in this approval request. Record actual outcomes separately; a build
does not establish PostgreSQL integrity or successful database verification.

## Implementation and observed verification

Implemented the catalogue schema, initial data, authenticated/admin API,
OpenAPI/types, factory-settings entry point, desktop/mobile editor and
maintenance/demo integration. Working-database deployment and order-form
integration remain outside this stage.

Verification completed on 10 November 2026:

- `make verify SCOPE=local` passed against its temporary PostgreSQL cluster:
  migration/schema comparison, 8 historical migration tests, 23 non-database
  backend tests, 62 API tests, both documented reset/seed cycles with refusal
  checks, representative catalogue reads after each seed, and the existing
  real-backend order/role E2E test. The temporary cluster was removed.
- `make verify` initially completed 282 browser cases with 275 passing and
  7 failing. Catalogue failures exposed error-message forwarding and mobile
  checkbox CSS defects, now fixed; catalogue locators were corrected for Ant
  Select/loading behavior. Two order cases lost trace files while the local
  E2E workflow cleared the shared parent output directory. The employee-filter
  case also required a focused retry.
- After the fixes, with browser outputs isolated from E2E, the command below
  passed all 14 selected desktop/mobile cases, including every previously
  failing case, plus frontend/fixture typechecks, lint, formatting and tooling
  checks:

  ```sh
  make verify GREP='mattress catalogue|employee filters combine|orders require showroom|order product type is required'
  ```

- `pnpm --filter @promebel/frontend build` passed. Backend typecheck/build and
  OpenAPI generation passed in the local verification workflow. Backend and
  feature documentation formatting, full lint and `git diff --check` passed.
- Visually inspected all six catalogue screenshots listed in
  `test-results/ui/artifacts.md`: list, price editor and conflict state on
  desktop and mobile. Labels, controls, prices and conflict recovery are
  readable, with the mobile checkbox layout corrected.

The workflow also exposed stale existing analytics assertions in order and
seed verification. They now check daily data in `team`, the payment exposure
contract, and current supported payment-detail views. No analytics production
behavior was changed.

No working CRM database, stored order, contract or document was modified.
Catalogue/order selection and its historical snapshots still require the
subsequent integration stage; existing manual mattress order fields remain.

## Standalone page follow-up

At the user's request, the catalogue now has a separate `/mattresses` route
and «Управление» → «Матрасы» navigation entry. Factory settings no longer
contain its link, and the catalogue no longer has a factory-settings heading
or back link. The former `/app-settings/mattresses` address redirects to the
standalone page. Both the page and navigation remain admin-only. No database
or API changes are required for this follow-up.

Standalone-page verification: `make verify` passed all 284 desktop/mobile UI
cases, frontend and fixture typechecks, lint, formatting and tooling safeguards.
Reviewed the six listed screenshots for the catalogue, management menu and
factory settings on both viewports. The separate navigation entry is readable,
factory settings contains no catalogue section/link, and no clipping was found.
No database-dependent checks or database changes were needed for this follow-up.

## Table views follow-up

Models, series and covers now use the CRM's standard table container, captions,
row counts, Russian pagination (25 records by default) and fixed edit actions.
Models additionally show series, description and variant count. Filtering and
switching tabs reset pagination; smaller result sets clamp the current page.
Mobile tables scroll horizontally. Editors, API contracts and database data
are unchanged.

`make verify GREP='mattress catalogue'` passed all 12 desktop/mobile cases and
its static/tooling safeguards. Inspected all six table screenshots listed in
the UI artifact manifest. Widened the action column after visual review so its
Russian heading fits on mobile, then repeated the focused verification.
No database operations were run for this change.

## CRM interaction consistency follow-up

Aligned all four requested interaction areas with the existing CRM patterns:

- Active-tab add action in the page header, with the standard large button.
- Shared `FilterPanel`, labelled fields, applied-filter count and explicit
  «Применить»/«Сбросить» actions; typing alone does not alter results.
- Modal editors using the order/customer form sizing, scrollable body, Russian
  close action and right-aligned cancel/save footer. Draft/conflict protection
  is retained.
- Expandable row details for every tab: full model descriptions, dimensions,
  covers and prices, plus series/cover relationships, state and timestamps.

The static safeguards from `make verify GREP='mattress catalogue'` passed.
After correcting test scoping for Ant Descriptions' layout tables and waiting
for the modal entrance animation in the geometry assertion,
`pnpm test:ui --grep 'mattress catalogue'` passed all 16 desktop/mobile cases.
A further focused price-edit run passed both viewport cases with assertions
that the close/save controls remain in the viewport. Fixture typechecking,
formatting and `git diff --check` also passed.

Reviewed desktop/mobile filter, modal, model/series/cover detail and price-editor
screenshots in the UI artifact manifest. Expanded metadata wraps on mobile;
wide price/relationship tables scroll within their containers. API contracts,
permissions and the database are unchanged; no database-dependent checks ran.

## Working-tree review corrections

Resolved PRW-001 through PRW-005 from the user-requested review:

- Price copying changes only existing destination prices, retaining sparse
  combinations and their availability.
- Duplicate detection canonicalizes cover UUID casing before any writes.
- Background refresh failures retain the complete editor draft and offer retry.
- A data router and `useBlocker` protect dirty editors during Back/Forward and
  other in-app navigation; document unload retains its browser warning.
- The bounded JSON parser accepts 512 KiB, including 2000 variants with maximum
  UTF-8 metadata. Oversized catalogue requests receive a Russian 413 message.
  OpenAPI and frontend types include the error response.

Verification for these corrections:

- `pnpm api:generate`, backend/frontend typechecks, lint, production frontend
  build, tooling checks and non-database backend verification passed.
- Approved `make verify SCOPE=api` passed all 63 integration tests and disposable
  PostgreSQL reset/seed checks. Mixed-case duplicate rejection is atomic and
  unique uppercase cover references retain the variant identity.
- Full `make verify` completed with 293 passed and three failures: the new
  history test's transition synchronization, an order assignment helper focus
  race, and an intermittent employee-filter loading failure. History assertions
  and the order helper now wait for the relevant transitions.
- Final focused `make verify GREP='mattress catalogue|order date and production days remain editable|employee filters combine'`
  passed all 22 catalogue and both order cases. Both employee-filter cases
  failed waiting for the Apply button while its loading indicator remained;
  they had passed in the preceding focused run. The overall suite is therefore
  not consistently green; this limitation is separate from the five fixes.
  Subsequent isolated `pnpm test:ui --grep 'employee filters combine' --repeat-each=2`
  passed all four cases with the final data router. The same four-case probe
  also passed with the previous BrowserRouter; neither isolated probe reproduced
  the loading failure or established its cause.
- Reviewed desktop/mobile refresh-warning and history-confirmation screenshots
  listed in `test-results/ui/artifacts.md`. Russian messages and actions fit;
  retry, cancellation and save remain reachable.

No schema, migration or seed changes were made for these corrections. The
approved API verification used disposable PostgreSQL only; the working CRM
database was not modified. No deployment or fresh independent review occurred.
