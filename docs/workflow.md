# Verification and deployment workflow

Choose checks based on the changed files and behavior. The database approval rule in [AGENTS.md](../AGENTS.md) applies to maintenance commands and disposable verification databases as well as the working CRM.

## UI changes

For small, isolated UI changes, start with focused verification:

```sh
# Match actual browser test names covering the changed behavior.
pnpm verify:ui --grep "assembly"
```

A passing focused run is sufficient when it covers the changed behavior, relevant Russian labels and important error states on desktop and mobile. Update or add relevant browser checks when needed. Keep both viewport projects enabled for initial verification; inspect the affected screenshots before packaging. Do not run the full browser suite solely to finish a small task.

Run the full browser suite when changes affect authentication, permissions, routing, shared application state/providers, shared API infrastructure, UI libraries or layout used across pages. Also expand to the full suite when coverage is unclear or failures indicate wider impact:

```sh
pnpm verify:ui
```

Both forms of the command run frontend and UI-test type checks, lint/format checks and tooling safeguards in parallel, then start only Vite and run the selected browser checks with two workers. `--grep` filters browser cases only; static checks and safeguards still run in full. Each browser case has independent in-memory fixtures and its own context. API responses are fixtures in memory. Unexpected API calls are blocked and fail the checks; the Vite proxy points to an unused local port, not the backend. Database connection and approval variables are removed from child environments. No PostgreSQL installation, backend process, migration or database fixture is required.

The browser checks cover all five employee roles, compact action icons, Russian labels/tooltips/errors, creation and editing forms, deletion confirmation/cancellation, recovery from failures, grouped costs and the absence of removed order fields. Role checks cover creation of senior technologists and claims managers with Russian labels, protected navigation, creation/deletion restrictions. Customer checks cover lookup, nested creation, validation, retry and preservation of the order draft and selected customer, including order delivery address/floor/elevator. They run with an English browser and a different timezone at desktop and mobile widths. Screenshots are saved under `test-results/ui/`; inspect the affected screen before packaging.

Client-page checks cover access for all five roles, individual contact/passport
details, legal-entity requisites, type-change restrictions, pagination beyond
50 records, empty/error states and creation through the shared order-customer
form. See [clients.md](clients.md). The customer-page HTTP contract can be
checked without a database after building the backend:
`pnpm --filter @promebel/backend exec node --test test/customers-page.test.cjs`.
It uses the real controller, validation and session guard with an in-memory
Prisma substitute.

After a browser-only failure, rerun the affected cases without repeating successful static checks:

```sh
# Rerun both desktop and mobile when both were affected.
pnpm test:ui --grep "compact actions"
# Use one project only when the failure is specific to that viewport.
pnpm test:ui --project desktop --grep "compact actions"
```

After checks and visual review, package and deploy only the frontend:

```sh
pnpm deploy:ui
```

This builds the frontend image once and starts only `frontend` with `--no-deps --wait`. It never starts migration or database services. Existing backend/database services must already be running. It retains `.docker/compose.env` and automatically includes `compose.dbeaver.yaml` when present.

`pnpm deploy:ui --dry-run` prints the exact command plan without using Docker. If the final image has already been built from the same sources, use `pnpm deploy:ui --no-build` to avoid rebuilding. Rebuild if source files change.

## API and database changes

For development with live source updates in the existing local Docker stack,
use `pnpm docker:dev`; return both apps to compiled images with `pnpm docker:prod`.
These app-only commands preserve Compose overrides and require PostgreSQL to be
running. They use `--no-deps` and do not initialize or migrate the database.
See [Docker development](docker/README.md#development-and-verification). The UI-only
deployment command remains `pnpm deploy:ui` and updates only the production frontend.

Explain the proposed database impact and obtain the user's explicit approval before changing models, migrations, database configuration or data. UI/API requests alone do not authorize those changes. Only after approval, acknowledge that approval with `--allow-database-changes`:

| Command                                                                                  | Scope and database effects                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify:api --allow-database-changes`                                               | Creates disposable PostgreSQL, applies existing migrations as setup, generates OpenAPI/types, checks the backend and runs authentication/order API tests that write fixtures. Removes the cluster afterwards. No frontend build or browser tests. |
| `pnpm verify:db --allow-database-changes`                                                | Creates disposable databases, verifies the standalone SQL baseline, migration/schema agreement and preservation of historical orders. Removes the cluster afterwards. No application build or API/browser tests.                                  |
| `pnpm verify:local --allow-database-changes`                                             | Full local database, API and real-backend browser workflow. Builds the backend once for API export/tests and the frontend once. Removes the disposable cluster afterwards.                                                                        |
| `pnpm verify:docker --allow-database-changes`                                            | Builds and verifies an isolated complete stack, initializes a disposable PostgreSQL volume, writes fixtures and removes that volume afterwards.                                                                                                   |
| `pnpm db:migrate --allow-database-changes`                                               | Generates migration files and applies changes to the configured development database.                                                                                                                                                             |
| `pnpm db:deploy --allow-database-changes`                                                | Applies committed migrations to the configured database.                                                                                                                                                                                          |
| `pnpm admin:create --allow-database-changes`                                             | Creates an administrator in the configured database.                                                                                                                                                                                              |
| `pnpm test:api --allow-database-changes`                                                 | Writes API fixtures to an already-migrated dedicated `TEST_DATABASE_URL` ending in `_test`.                                                                                                                                                       |
| `pnpm test:e2e --allow-database-changes`                                                 | Writes users/orders/sessions through a real test API; use a dedicated test stack.                                                                                                                                                                 |
| `pnpm env:setup --allow-database-changes` / `pnpm docker:setup --allow-database-changes` | Creates local database connection configuration or Docker database credentials/configuration.                                                                                                                                                     |
| `pnpm docker:up --allow-database-changes`                                                | Starts the full stack and may initialize PostgreSQL/apply migrations. Retains the DBeaver override when present.                                                                                                                                  |
| `pnpm docker:admin --allow-database-changes`                                             | Creates the initial administrator through Docker.                                                                                                                                                                                                 |
| `pnpm docker:demo-reset --allow-database-changes`                                        | Transactionally deletes every application record, including users, sessions and factory settings, then creates deterministic demo employees, showrooms, customers, orders, contracts and payments. Keeps the schema and migration history.        |
| `pnpm docker:down --allow-database-changes`                                              | Stops the full stack, including PostgreSQL; retains its volume.                                                                                                                                                                                   |

The acknowledgement flag does not grant permission. Guarded commands refuse before setup or child execution without that flag or an acknowledgement inherited from an approved parent command. The internal environment acknowledgement is `PROMEBEL_DATABASE_CHANGES_APPROVED=1`; do not set it globally or persist it in environment files.

These guards protect the documented workflow; they are not database access control. Direct SQL, Prisma CLI, low-level workspace commands and raw Docker commands can bypass wrappers and remain subject to the approval rule. API tests that write data also guard direct execution. No database approval is needed for frontend checks or for generating a client from the existing approved Prisma schema; code generation does not connect to a database.

### Demo reset maintenance and verification

Changes to the Prisma schema, migrations, database constraints, enums, roles or
database-backed business rules must review
`apps/backend/src/scripts/demo-reset.ts`. Update its dependency-safe deletion
order and mock-data generation whenever the new schema or behavior requires it.
The detailed data contract is in
[the database guide](database/README.md#demo-reset-maintenance-contract).

Before any database execution, run the non-database checks:

```sh
pnpm db:generate
pnpm --filter @promebel/backend typecheck
pnpm --filter @promebel/backend build
pnpm lint
node --test tests/tooling/workflow.test.mjs
```

After explicit approval for database changes, validate the reset only against a
dedicated disposable stack or test stand, never against production. Apply all
committed migrations first, take a backup when the target contains data, then
run the reset twice. The first run proves migration/reset compatibility; the
second proves that replacement of already populated demo data remains safe:

```sh
make backup
pnpm docker:demo-reset --allow-database-changes
pnpm docker:demo-reset --allow-database-changes
```

After each run, sign in with the newly entered administrator credentials and
check the health endpoint plus the users, showrooms, customers, orders and
statistics screens. Confirm that all supported roles and representative
contract/payment variants exist. A build alone is insufficient because it
cannot detect database check constraints, triggers or foreign-key deletion
order failures. Record the disposable/test target and result in the final
report; do not claim reset compatibility when the database-backed run was not
performed.

For approved verification, local PostgreSQL tools are detected on PATH or under the macOS installer directory; `PG_BIN` overrides their location. Browser checks use installed Google Chrome automatically on macOS, or `PLAYWRIGHT_CHANNEL` when provided. Existing migrations are used without editing them. Temporary test clusters never use the working database connection.

## Execution order and reporting

Read relevant files and review the precise patch. Run independent checks together when they do not modify shared generated artifacts or compete for servers/ports. Use `Promise.allSettled` to inspect every result. Keep generation, edits, dependent checks, database approval and deployment sequential.

For UI work, run checks and inspect desktop/mobile screenshots before building the deployment image. Broaden or repeat checks when new changes, failures or unresolved concerns warrant it; use the full workflow for changes spanning application/database behavior.

The final report should state the behavior changed, where it is available, what was checked and any unverified scope. Keep progress updates focused on findings and the next uncertainty being resolved.
