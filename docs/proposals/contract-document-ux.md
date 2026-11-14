# Contract document UX and error prevention

## Implemented without additional schema changes

- Shared-value edits show old/new rendered values and affected templates before
  saving. Seller details use the same impact review. Display-name-only edits and
  unused values avoid an unnecessary confirmation.
- The catalog distinguishes system shared values, custom values, factory
  defaults and contract/customer data. Number previews use decimal strings,
  normalize trailing zeros and preserve precision. Units remain explicit DOCX
  text; no unit is guessed or stored by this change.
- Changed editors warn before dismissal and browser reload/close. This is not
  durable recovery of unfinished form values or a general SPA navigation guard.
- Placeholder groups start collapsed, expand for search results and restore the
  previous expansion state when search is cleared.
- Template review identifies the contract type and filename; compares uploaded
  placeholders with those in the current template; warns about removed fields,
  empty templates and factory defaults. These are advisory checks, not newly
  invented legal/content requirements. It does not compare arbitrary DOCX text.
- A fresh test PDF, explicit review acknowledgement and a publication confirmation
  precede publication. Browser PDF viewing is optional; downloading remains the
  fallback. Server ownership, expiry and optimistic checks remain authoritative.
- Draft references are scoped by employee and template in the current tab's
  session storage. Values and PDF contents are not persisted there. Reloading
  requires a new PDF check. Expired drafts cannot be published.
- Order documents distinguish generation, current PDF download and creating a
  new revision after material order changes. A saved PDF remains downloadable
  separately before a new revision is created. Generation reviews customer,
  contract number and financial amounts. Existing permissions are preserved.
- The order API additively exposes existing latest-document `revision`,
  `generatedAt` and `templateVersion` fields. Storage paths, content hashes and
  variable snapshots remain private. No document or order rows are rewritten.

## Implemented: durable template publication history

The current `contract_template_states` table stores only each active template.
Managed DOCX files are immutable, but their presence alone does not provide a
reliable version history, author, publication note or restoration workflow.

The initial attempt to start `make verify SCOPE=db` was rejected because the
general instruction to continue was not accepted as explicit approval. The user
subsequently confirmed this exact schema/migration scope and both disposable
verification scopes. Both checks then passed. The migration was applied only to
temporary PostgreSQL databases; working-database deployment remains unrequested.
The approved additive scope is:

1. Add `contract_template_revisions`, with `(template_id, version)` as its primary
   key. Fields: immutable `storage_reference` (varchar 100), `content_hash`
   (varchar 64), nullable `published_at` (timestamptz), `recorded_at` (timestamptz,
   default now), nullable `published_by_id` (bigint), nullable publisher-name
   snapshot (varchar 255), original filename (nullable varchar 255), change note
   (nullable varchar 1000), and restored-from version (nullable integer).
2. Reference `contract_template_states.id` with RESTRICT deletion and
   `users.id` with SET NULL on deletion; retain the publisher-name snapshot.
   Constrain version/restored-from version to nonnegative values. The composite
   key supports per-template history; add an index for the publisher foreign key.
3. Backfill exactly the currently managed state of each existing template, using
   its current version/reference/hash and known update timestamp. Leave unknown
   author, filename and note NULL. Do not fabricate older publication history.
   For a legacy/bundled template without managed state, capture its current DOCX
   as a version-zero baseline on its first managed publication, with unknown
   publication date/author explicitly NULL.
4. On publication, prepare immutable files outside the transaction. Atomically
   record the revision and update active state/usages using the existing
   serializable/optimistic checks. Concurrent publication must produce one
   successful new version and one conflict, without a partial history row.
5. Admin-only history/read-DOCX/restore actions. Restoration creates a draft from
   the historical DOCX and uses the normal validation, fresh PDF review and
   publication workflow to create a new version. It never rewinds the version
   counter, rewrites existing PDFs or silently restores previous shared values.
6. Update Prisma relations, a new migration, OpenAPI/client types, history UI,
   reset table mapping, demo seed and affected verification/docs together. Reset
   includes revisions before referenced state/users; representative demo records
   cover imported current state, a later publication and restoration metadata.

Existing template state, custom values, orders, PDFs and variable snapshots are
preserved. The migration adds a table and copies current state metadata; it does
not delete records or attempt to reconstruct unknown past revisions. Reverting
the application should leave the new table intact. Apply the migration before
deploying code that writes publication history.

Approved verification: non-database build/static tests, then
`make verify SCOPE=db` and `make verify SCOPE=api` on disposable PostgreSQL only,
including history backfill, competing publications, restoration, historical
immutability and two reset/seed cycles. No working-database migration, reset,
seed or deployment is included in this approval.

## Remaining product decisions and limits

### Stage-three generation guard — explicitly approved

The user explicitly confirmed this rule and `make verify SCOPE=api`, and chose
advisory comparisons without mandatory publication blocks. No schema/migration
or historical-data transformation is introduced. The rule is limited to requests that explicitly
provide the order version reviewed by the employee:

- Add optional nonnegative integer `expectedOrderVersion` to both document POST
  bodies. Existing empty-body requests retain their behavior. The frontend sends
  the version captured in the confirmation and never silently retries generation
  with a newer version.
- Before conversion, compare that value with the order version read alongside
  the contract. On mismatch return HTTP 409 with a Russian instruction to refresh
  the order and review it again, without creating a PDF revision.
- Inside the existing short serializable persistence transaction, lock/read the
  same order row (`SELECT ... FOR UPDATE`, parameterized) and compare again.
  Hold the lock only while persisting the result, never during PDF conversion.
  Preserve the existing contract-version check. If a conflict is detected after
  rendering, delete the newly prepared PDF file through existing cleanup logic;
  retain all earlier revisions and readiness markers.
- Do not increment order versions merely to check them. No existing order,
  customer snapshot, template, amount or PDF is backfilled or rewritten. Roles,
  CSRF requirements, successful HTTP 204 and download endpoints are unchanged.
- Inspect/update controller DTOs, service, generated API types, both frontend
  actions, in-memory fixtures and concurrency/regression coverage together.
  Demo seed was inspected: it does not invoke document generation, so no seed
  data change is needed for this optional guard.
- Approved execution: `make verify SCOPE=api` on disposable PostgreSQL
  only, covering stale requests, an order changed during conversion, main and
  mandatory documents, no partial revision/file and legacy empty-body requests.
  Static/non-database and desktop/mobile checks are also planned. No working
  database operation, schema change, reset or deployment is requested.

The advisory comparison against bundled DOCX and placeholder error suggestions
introduce no new mandatory contract content. Candidate DTOs add optional
`referenceVariables`, derived from the bundled DOCX independently of the active
replacement. An unreadable reference is reported as unavailable rather than
blocking an otherwise valid upload. Existing candidates refresh this metadata
on their next test-PDF preview.

Unknown placeholder errors distinguish incompatible contract types from likely
typos. Suggestions use only compatible catalog entries and never modify DOCX
automatically. Missing common values lead to the shared editor or factory
settings. History restore errors use the same guidance.

Read-only `GET /contracts/:id/documents/check` and `mandatory/check` expose the
actual saved customer name, order version, amounts and advisory missing-field
labels for the selected template. They use the contract's customer snapshot and
current delivery fields, matching generation. They do not render or persist a
PDF. Zero floors/amounts/settings remain valid values. The review links to order
fields and the customer list and explains that customer edits require resaving
the order. Template/settings actions are shown only to administrators.

- Strict mandatory information still needs an agreed business checklist. The
  user selected warnings against bundled templates, not new required fields.
- Shared-value changes intentionally affect future generations, not existing
  PDFs. No retroactive document regeneration is introduced.
- Readiness after material order edits uses the existing issued-at markers. This
  is not comprehensive change tracking of every external/shared data source.
- The confirmation reviews server preflight data and submits its order version.
  It does not pin every shared value or template version between review and
  conversion. Legacy clients omitting the optional expected version retain their
  previous behavior; the UI always sends the reviewed version.
- Durable cross-device drafts, full DOCX text diffs, historical PDF browsing and
  viewing variable snapshots need separate endpoint/storage and UX design.
- Automated browser fixtures exercise the workflow, not LibreOffice pagination
  or the quality of the legal text. A human still needs to review real PDFs.

## Verification

### Stage-three implementation

- Non-database backend checks and focused desktop/mobile guidance/preflight
  checks passed: snapshot-based warnings, zero values, allowed/denied read-only
  preflight access, compatible typo suggestions and advisory coverage.
- After explicit confirmation, `make verify SCOPE=api` passed all 67 integration
  tests, including stale versions for both document kinds, invalid version
  payloads, legacy empty bodies and an order-only change during conversion.
  That race preserved contract readiness/version, created no document revision
  and left the prepared-PDF directory empty after cleanup. Both demo reset/seed
  cycles and representative role reads also passed.
- The API scope used a temporary localhost `promebel_test` cluster and temporary
  document/template storage. No additional migration or working-database
  operation was performed.
- Final `make verify` passed all 344 browser cases on desktop/mobile and all
  static/tooling safeguards. The earlier order-form timeout did not recur.
  Visual inspection covered the final mobile conflict alert (with its refresh
  action below the text), compatible typo suggestions, and desktop preflight
  warnings. Screenshots are listed in `test-results/ui/artifacts.md`. No commit,
  deployment or working-database migration was performed.

### History implementation

- Backend build/typecheck, repository ESLint and tooling workflow checks passed.
  The non-database backend allowlist passed again against the final compiled
  atomic-file-publication helper.
- OpenAPI and frontend types were regenerated from DTOs. The existing activation
  endpoint accepts an optional string `changeNote` (up to 1000 characters);
  old empty-body requests remain compatible. Candidate filename/source-version
  metadata is additive and optional for compatibility with existing drafts.
- Admin-only history uses cursor pagination (20 rows), historical DOCX download
  and restoration to a fresh candidate. New history DTOs omit storage paths,
  hashes and publisher account identifiers. Existing role guards remain in force.
- In-memory backend coverage verifies allowed/denied history/restore routes,
  publication authors/notes, honest version-zero metadata, history cursors and
  the requirement to preview a restored candidate before publication.
- Focused browser checks cover pagination, unknown legacy metadata, downloads,
  failed restoration, cancellation, fresh PDF review and monotonically increasing
  publication versions. The final command passed all 20 matched cases on desktop
  and mobile, together with frontend/UI-fixture typechecks, ESLint, formatting
  and tooling safeguards:

  ```sh
  make verify GREP='contract history|contract templates|contract variables|contract placeholders|contract settings|contract safety|seller settings'
  ```

  Desktop/mobile history screenshots were inspected after removing the success
  toast from screenshot timing. Version labels, authors, comments and controls
  fit both viewports. Evidence is in `test-results/ui/artifacts.md`. The complete
  browser suite was not rerun for this isolated history scope.

- After explicit user confirmation, `make verify SCOPE=db` passed all 11
  migration cases and reported no difference between migrations and Prisma.
  The history case preserves the original managed state/version/timestamp,
  retains unknown author/filename metadata as NULL, and checks foreign keys,
  publisher-name preservation and nonnegative version constraints.
- `make verify SCOPE=api` passed all 65 database integration cases plus its
  fresh build/typecheck/lint and non-database backend group. Two competing
  publications produced one success and one conflict, with exactly the baseline
  and winning history records. Historical DOCX remained downloadable after a
  custom placeholder was deleted; restoring that incompatible version was
  rejected. Restoring the valid baseline published a new version with its note
  and source version while earlier history rows and PDF snapshots stayed intact.
- The API scope completed two demo reset/seed cycles, checking repeated empty
  resets, refusal to seed populated data, both-role logins and representative
  reads. Seeded history contains a baseline, a publication and restoration
  metadata referencing the seeded administrator.
- Both database scopes used separate temporary `promebel_test` PostgreSQL
  clusters on localhost; their processes exited successfully after cleanup.
  Template/document verification storage was also scoped to temporary paths.
  No working database, commit, push or deployment was touched. The real
  LibreOffice layout remains unverified; converter stubs cover document data
  substitution and workflow rather than final pagination.

### Earlier first-stage implementation

- `pnpm api:generate`: passed; the additive latest-document metadata contract
  was generated from the DTO. Its OpenAPI/type diff was inspected.
- `make verify SCOPE=backend`: passed backend build and the non-database
  allowlist. The added presenter case checks main/mandatory metadata, missing
  documents and exclusion of storage references/variable snapshots.
- `make verify`: 333 of 334 browser cases passed. One desktop order-date/form
  case timed out while selecting the order tab; no contract-workflow case failed.
  Static/tooling checks passed. The timeout was not reproduced on either
  viewport in the subsequent focused run; its underlying cause is not proven.
- Final focused command (30 cases, all passed, including both viewports):

  ```sh
  make verify GREP='contract templates|contract variables|contract placeholders|contract settings|contract safety|seller settings|contract from the download list|unissued contract|mandatory contract separately|edited furniture contract|every generated contract|order date and production days'
  ```

  This also passed frontend/UI-fixture typechecks, ESLint, formatting and tooling
  safeguards after the final visual refinements. It covers value-impact review,
  cancellation, unsaved edits, duplicate names, exact decimal preview, draft
  recovery, optional PDF iframe loading, explicit publication, expired/empty
  drafts, source/search behavior and generation/download/revision actions.

- Desktop/mobile visual inspection covered publication review, shared-value
  impact, the value editor and the document list. The latest focused screenshots
  and broader-run artifacts are retained in `test-results/ui/artifacts.md`.
- Initial focused failures were corrected: action/dialog assertions were scoped
  to the new behavior, and the test bootstrap was restricted to the main frame
  after it tried to access session storage in the PDF viewer's opaque frame.
  The runtime error disappeared in the focused rerun.
- `git diff --check` and proposal formatting passed. No new schema, migration,
  database operations, commit, push or deployment were performed in this UX
  task. The pre-existing template-variable migration remains unchanged.

The first-stage database limitation above was resolved by the explicitly
approved history verification recorded in this document. Earlier results in
`contract-template-variables.md` remain historical evidence for that preceding
implementation. PDF fixtures do not verify real LibreOffice layout or legal
completeness.
