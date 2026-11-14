# Contract variables and template activation

Status: implemented and verified; database scope and disposable db/api verification approved by the user.

## Behavior

Keep the seven contract types fixed in code. Extend the administrator-only
contract-template section with a searchable variable catalog, editable shared
settings, custom settings, candidate validation, a test PDF and explicit
activation. Designers retain document-generation access and cannot manage
variables or templates. Russian labels and errors remain the only UI language.

The catalog distinguishes built-in order/customer variables, existing factory
settings and custom variables. Built-in values remain derived from the selected
contract. Existing seller settings remain in `factory_settings`; do not copy
those values into a second editable source. Each custom setting has one shared
value across all seven template types.

Custom settings have a Russian label, a stable unique key beginning with
`custom_`, a type (`text`, `multiline`, `number`) and a value. Suggest a key at
creation and allow the administrator to choose it before saving. Keys and types
are immutable after creation; labels and values are editable with optimistic
version checks. Numbers travel as canonical decimal strings, without floating
point conversion, and render with `ru-RU` formatting. Text and multiline values
are inserted as plain document text. Formulas, nested expressions and variables
referencing other variables are outside this scope.

Show each variable's source, placeholder, value where applicable and the active
templates using it. Provide search and copy-placeholder actions. Only built-in
variables available to a particular contract type and registered custom keys
are valid in that type's template. Reject unknown variables with their names
in the error. Prevent deletion of custom variables referenced by active
managed templates. Historical PDF snapshots survive deletion of unused keys.

## Candidate and activation workflow

Uploading a DOCX creates a candidate instead of immediately replacing the
active template. Validate its format, size, syntax and variables. The existing
5 MiB upload and expanded-content limits remain in effect.

Generate a test PDF using explicitly fictional contract/customer data and the
current shared settings. Mark the test document clearly and keep it outside
contract document history. Return it to the administrator for inspection.
A failed validation or conversion leaves the active template untouched.

Activation requires the candidate to have a successful test render. Bind that
result to its content hash, administrator, active-template version and settings
versions; reject stale candidates and require another test render when the
relevant settings or active template change. Render outside database
transactions. Store candidate metadata and immutable DOCX files under the
existing persistent contract-template storage directory; candidates expire.

The activation transaction changes the active file reference and its variable
usage rows together, with optimistic version checks. Foreign keys and the
existing serializable-transaction helper protect activation against concurrent
variable deletion. Files are prepared before the transaction; a failed
transaction never activates a partially written file. Old immutable files must
not be removed while they can still be referenced.

Retain the existing upload URL, but change its frontend/API contract to return
candidate information instead of immediately activating. Update its only known
consumer, API schema, fixtures, tests and documentation in the same change.
Add explicit candidate preview/activation endpoints and expose active versions
and variable usage through admin-only reads.

## Proposed database scope

Add three Prisma models/tables in one new additive migration:

1. `ContractTemplateVariable` / `contract_template_variables`: UUID identity,
   unique stable key, display label, checked type, text value, optimistic version,
   creation and update timestamps. Store numeric values as validated decimal
   strings in the same value column. Add nonblank, type and key-format checks.
2. `ContractTemplateState` / `contract_template_states`: template ID as primary
   key, immutable-file storage reference, content hash, optimistic version and
   update timestamp. Restrict IDs to the seven supported code identifiers.
   Rows are created when a managed candidate is first activated.
3. `ContractTemplateVariableUsage` / `contract_template_variable_usages`:
   composite primary key `(template_id, variable_id)`, a foreign key to template
   state with cascading deletion, and a foreign key to custom variables with
   restricted deletion. Index `variable_id` for usage lookup and delete checks.

Add nullable `variables_snapshot JSONB` to `contract_documents`, checked as a
JSON object when present. New document revisions save the exact resolved
built-in and custom values used by the renderer in the same transaction as
revision metadata. Preserve the existing template-version hash.

Existing variable/state/usage tables do not exist, so there is no backfill for
those tables. Existing document rows retain NULL snapshots: historical values
cannot be reconstructed reliably. No orders, customers, contracts, payments,
factory settings, generated PDFs or uploaded DOCX files are deleted or rewritten.
When a template has no state row, retain the current uploaded-file/bundled-file
fallback. Existing uploaded templates remain active until explicitly replaced
through the candidate workflow.

The nullable document-column addition needs a brief schema lock; coordinate
migration before starting the new backend. The migration does not regenerate
PDFs or inspect filesystem content. Working-database migration execution and
deployment require a separate user request.

## Demo data and verification

Update `database-maintenance.ts` with all three new table mappings and keep
reset/empty-database checks exhaustive. Extend `demo-reset.ts` with valid sample
text, multiline and numeric custom settings. Do not activate fake template
references or write DOCX files during seeding. Keep existing representative
orders, supported roles, payment and installment data intact. Extend reset/seed
verification and migration history documentation accordingly.

Run Prisma generation, backend typecheck/build, lint and tooling safeguards
before database execution. Add focused in-memory HTTP tests for admin/designer
and expired-session behavior, variable validation, unknown placeholders,
optimistic conflicts, candidate ownership, preview failures, activation and
snapshot orchestration. Regenerate OpenAPI and frontend types sequentially.

Run the approved `make verify SCOPE=db` and `make verify SCOPE=api` only against
their disposable PostgreSQL targets. Verify additive migration/data preservation,
foreign-key restrictions, transaction conflicts and reset/seed compatibility
using the existing repeated-reset/seed procedure. These commands do not approve
migration, reset or seed operations against the working CRM database.

Use browser fixture tests for variable creation/editing, searching/copying,
validation errors, preview/activation, stale-candidate recovery and designer
access denial. Run full `make verify` because shared API error handling and
routing may be affected, then inspect relevant desktop/mobile screenshots.
Report the separately observed mattress-editor viewport failures from the
previous change if they recur; do not silently weaken those assertions.

## Verification observed during implementation

- `make verify SCOPE=db`: passed all 10 migration cases; schema comparison
  reported no difference. Historical revision metadata was preserved with a NULL
  variable snapshot, and SQL restrictions were exercised.
- `make verify SCOPE=api`: passed all 65 database integration tests, including
  competing activation requests, deletion/activation races and immutable
  per-revision values. Its non-database backend group also passed.
- The API scope completed two reset/seed cycles, with repeated empty resets,
  refusal to seed populated data, supported-role logins and all three custom
  value types checked after each seed.
- Both database scopes used disposable local PostgreSQL `promebel_test` databases
  and removed their clusters afterwards. The working database was not migrated,
  reset or seeded.
- `make verify`: passed the complete browser suite and its static/tooling checks.
  No mattress-editor viewport failures recurred in this run.
- Final focused `pnpm test:ui --grep 'contract templates|contract variables'`
  passed all six cases across desktop and mobile after local editor refinements.
- Desktop/mobile visual review covered catalog search and usage restrictions,
  variable creation, candidate preview, stale-settings recovery and the activated
  template list. The editor's Save and Close controls have viewport assertions.
  Relevant screenshots are listed in `test-results/ui/artifacts.md`.

Automated document tests use a temporary converter stub; they verify DOCX
substitution, the test-document marker and persisted values, not LibreOffice's
PDF pagination. Host LibreOffice was unavailable. Existing runtime conversion
is reused. No deployment, commit or push has been requested for this change.

## Subsequent seller-editor relocation

The seller's legal name and director now have an «Изменить» action in the
contract-variable catalog. Both open «Реквизиты продавца». The factory-settings
page contains only the four calculation percentages and the installment limit,
with a link explaining where seller details moved. Existing values and the
`seller_legal_name` / `seller_director_name` placeholders remain unchanged.

`PATCH /factory-settings/seller` accepts the two seller fields plus the existing
shared version. It is admin-only and preserves calculation fields, including
unconfigured NULLs. The existing PATCH remains compatible with full requests;
omitted seller fields now preserve their values, while explicit NULL is invalid.
OpenAPI, generated frontend types and both fixture/test layers were synchronized.
No additional schema change, migration or data backfill was introduced.

For this relocation, the non-database backend suite passed all 26 tests and the
focused browser run passed all 18 matched cases on desktop/mobile. Static checks
passed after correcting a type-only import. Visual review covered both factory
forms and the seller editor; screenshots are in `test-results/ui/artifacts.md`.
Database-backed checks were not rerun for this later UI/API scope. The full
322-case and disposable database results above apply to the preceding template
implementation. No working-database operations or deployment were performed.

## Subsequent compact settings and placeholder navigation

The «Настройки договоров» tab now contains only editable seller details and
custom settings in a compact searchable table. Pagination shows ten settings on
desktop and six on mobile. Long values expand on demand; usage counts open the
template names instead of repeating those names in every row.

Each template has a «Плейсхолдеры» action opening its own side panel. The default
view shows placeholders used by that template; «Все доступные» also includes
unused compatible placeholders. Search, category groups, direct copying and
expandable explanations/examples support editing the DOCX. Opening another
template resets the panel's search and view. Stable placeholder keys, API
contracts and stored data are unchanged by this frontend redesign.

The focused browser run passed all 22 matched desktop/mobile cases. After final
visual refinements, all six affected placeholder/settings cases passed again.
Frontend and UI-fixture typechecks, focused ESLint and formatting checks passed.
Desktop/mobile screenshots were inspected for the compact table, long keys,
grouped panel and search results; evidence is in
`test-results/ui/artifacts.md`. The full browser suite and database checks above
were not rerun for this frontend-only redesign. No additional database changes,
working-database operations, deployment or commit were performed.
