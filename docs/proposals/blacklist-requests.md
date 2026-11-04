# Blacklist requests and administrator decisions

Status: schema, migration and disposable db/API verification approved by the user on 4 November 2026.

## Behavior and permissions

Designers can submit a request. Admins add directly and cannot submit pending requests. Designers see only their own
requests; administrators see all requests and can approve or reject pending ones.
Rejected requests require a nonblank rejection reason. Requests are immutable
apart from a single decision. Pending/rejected requests do not block orders.
Only active `blacklist_entries` participate in the existing customer/phone check.
Admins retain direct entry creation, represented by an immediately approved
request with the same requester and reviewer. Existing list/edit/delete entry
routes and response shapes stay compatible. Editing/deleting an active entry
does not rewrite the original request or decision.

## Proposed database scope

Add `blacklist_requests` with UUID primary key and the same person snapshots as
`blacklist_entries`: required `last_name`/`first_name` VARCHAR(255), nullable
`middle_name` VARCHAR(255), nullable `phone_number` VARCHAR(12), nullable address
TEXT and order_number VARCHAR(255), required reason TEXT. Keep the existing
input rules and E.164 normalization, without a phone uniqueness constraint.

Additional fields:

- `customer_id`: nullable UUID, customer FK with SET NULL on deletion.
- `status`: VARCHAR(20), default `pending`; CHECK restricts it to pending,
  approved or rejected.
- `created_by_id`: required BIGINT, user FK with RESTRICT on deletion.
- `created_at`: required TIMESTAMPTZ, default current timestamp.
- `reviewed_by_id`: nullable BIGINT, user FK with RESTRICT on deletion.
- `reviewed_at`: nullable TIMESTAMPTZ.
- `rejection_reason`: nullable TEXT.
- `entry_id`: nullable unique UUID, blacklist-entry FK with SET NULL on deletion.

CHECK constraints require nonblank first/last names and reason, canonical phone
when present, and consistent decision metadata: pending has no reviewer/time,
entry or rejection reason; approved has reviewer/time and no rejection reason;
rejected has reviewer/time and a nonblank rejection reason but no entry. Approved
requests may have a null entry after its removal; old entries need no request.
Review time cannot precede submission time. Person/reason lengths follow DTO
limits. Add indexes for customer/reviewer FKs, descending created_at/id, and
status/created_at/id and requester/created_at/id for the two queue views.

Use conditional pending-to-final updates inside a transaction. Approval creates
one active entry from the stored snapshot and links it before commit. A second
review receives HTTP 409 and cannot create a second entry. On any failure the
entry and decision both roll back. No order schema/query change is needed.

## Existing data, rollout and demo reset

Use one additive migration and Prisma inverse relations on User, Customer and
BlacklistEntry. No existing rows, IDs, names, dates or blocking behavior are
rewritten; no fabricated approvals/backfill; no new configuration. Creating the
new empty table/FKs briefly takes normal DDL locks on referenced tables. Apply
migration before the backend version that queries requests.

Update demo reset to delete requests before entries/customers/users, and create
representative pending, approved and rejected requests for supported roles.
Keep the two existing active demo entries. Extend demo-reset verification to
exercise request access and approval state without changing working data.

## API and interface

- GET/POST `/api/v1/blacklist/requests`: paginated role-scoped list and designer submission.
- GET `/api/v1/blacklist/requests/summary`: role-scoped pending count.
- POST `/api/v1/blacklist/requests/:id/approve`: admin-only decision.
- POST `/api/v1/blacklist/requests/:id/reject`: admin-only decision with reason.

The server derives actor IDs/status/timestamps; clients cannot supply them.
List filters include status; stable sort is descending creation time and UUID.
Use generated OpenAPI/frontend types, explicit nullable decision fields and
Russian errors and labels. The page has active entries and requests tabs,
a pending badge, reusable submission form, request details and admin review
confirmation dialogs. Existing admin direct-add/edit/delete remains available.

## Verification scope

Run Prisma generation, backend typecheck/build, lint/tooling checks and backend
in-memory HTTP/service regressions without a database. Run full UI verification
with fixtures and desktop/mobile screenshot review.

With explicit approval, run `make verify SCOPE=db` and `make verify SCOPE=api`
against disposable PostgreSQL only. The API scope applies migrations, tests real
approval/rejection/concurrency/rollback/order blocking and runs the documented
two-pass demo reset. Do not migrate/reset the working or production database.

## Implementation and verification evidence

Implemented the request API/UI, immutable snapshots and admin decisions,
conditional transactional approval and immediate-approval audit for direct admin
additions. The existing order check still reads active entries only. Updated
OpenAPI/frontend types, permissions, UI fixtures, documentation and demo reset.
Earlier uncommitted changes granting everyone read-only blacklist access were
preserved. Also corrected the existing showroom browser assertion to accept
valid pagination parameters while checking the exact pathname.

Checks completed on 4 November 2026:

- `make db ACTION=generate`, backend typecheck/build, `pnpm lint`, workflow tooling
  tests and `node scripts/verify-backend.mjs --skip-build`: passed.
- `pnpm api:generate`: passed; generated diffs add the five request operations,
  request/status/reviewer/decision fields and rejection input without changing
  existing entry responses.
- `make verify SCOPE=db`: passed on disposable PostgreSQL `promebel_test` at
  `127.0.0.1:60261`; all 35 migrations applied, no Prisma drift, historical order
  preservation passed; temporary cluster removed.
- `make verify SCOPE=api`: passed on disposable PostgreSQL `promebel_test` at
  `127.0.0.1:60278`; 54 API tests passed. New coverage proves role-scoped request
  access, pending/rejected order creation, customer-ID/phone blocking after
  approval, concurrent approvals yielding one success/one conflict, actual
  transaction rollback after injected entry failure, audit retention after
  removal and direct-admin approved audit. Both demo resets and their affected
  role/read/state checks passed; temporary cluster removed.
- `make verify`: static/tooling checks passed; browser run passed 180/184 cases.
  The four failures were new request cases: ambiguous alert selection, query
  retry timing and a loading icon changing the review button's accessible name.
  Corrected selectors/retry expectation, connected the status filter label and
  supplied stable Russian review-button labels. All 176 pre-existing UI cases
  passed, including the corrected showroom test.
- Final `make verify GREP=blacklist`: all 20 blacklist desktop/mobile cases,
  frontend and UI-fixture typechecks, ESLint, Prettier and tooling tests passed.
  This includes all new request cases and the existing blacklist coverage.
  After visual review the admin action column was narrowed to 140 px, leaving
  more room for names on mobile and the full date on desktop; the final focused
  run covers that source. `git diff --check` passed.

Latest screenshots and their manifest are under `test-results/ui`, with the
manifest at `test-results/ui/artifacts.md`. Desktop/mobile review covers
submission/own requests, admin decisions and rejection/error/conflict dialogs:
Russian labels, readable content, usable controls and contained horizontal
table scrolling. The pagination regression initially used an Ant Design
selected-input click intercepted by its display label; switching the test to
the supported keyboard interaction resolved it.

No migration, reset or deployment was run against the working or production
database. Apply `202611040002_blacklist_requests` to each approved target before
starting the updated backend. No real-backend browser E2E or deployment was
performed by this implementation.

Subsequent admin-flow correction: only designers can submit pending requests;
admins see only «Добавить в ЧС» and the submission API rejects admins with 403.
Admin direct addition and review of employee requests remain available. No
additional schema/data or demo-reset changes were needed; the seeded pending
request is already authored by a designer. Regenerated API artifacts retained
their shapes. Backend in-memory guard/DTO checks and targeted backend lint
passed. Final full `make verify` passed all 186 desktop/mobile UI cases plus
static/tooling checks; the final admin/designer screenshots in the artifact
manifest were visually inspected on both viewports.
