# API verification

Regenerate contracts after backend source changes:

```sh
pnpm api:generate
pnpm context:summary
```

Inspect targeted generated diffs and affected consumers rather than loading the
complete OpenAPI document or generated frontend schema. Run the non-database
backend path when its coverage matches the change:

```sh
make verify SCOPE=backend
```

This generates the Prisma client without connecting to a database, builds the
backend once, then runs an explicit allowlist: configuration, blacklist access, factory-settings
access, contract-template access/file validation, mattress catalogue access/validation, customer pagination, payment access, employee filtering and statistics controller tests. Controller
suites use real validation/guards with an in-memory Prisma substitute. Working
database/admin environment variables are removed from child processes. Local
HTTP sockets are still required. No PostgreSQL, migrations or data fixtures run.

After a successful build with unchanged backend source, rerun just these tests
with `node scripts/verify-backend.mjs --skip-build`. Do not reuse stale compiled
output after source changes. API/full verification includes this same group
after OpenAPI generation without rebuilding. Keep DB-writing tests separately
approval-gated; never replace this allowlist with the full test glob.

Database-backed API verification requires explicit approval before execution:

| Command                      | Effect                                                                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make verify SCOPE=api`      | Creates disposable PostgreSQL, applies existing migrations, regenerates contracts, checks the backend and runs API tests that write fixtures; removes the cluster afterwards. |
| `make verify SCOPE=test-api` | Writes API fixtures to an already migrated `TEST_DATABASE_URL` ending in `_test`.                                                                                             |
| `make verify SCOPE=e2e`      | Writes users, orders and sessions through a dedicated test API.                                                                                                               |
| `make verify SCOPE=local`    | Runs the complete local database, API and real-backend browser workflow in a disposable cluster.                                                                              |
| `make verify SCOPE=docker`   | Builds and verifies an isolated stack with a disposable PostgreSQL volume.                                                                                                    |

The API and local scopes reset and seed the disposable demo database twice,
check empty tables after repeated resets and refusal of a repeated seed. After
each seed, `demo-reset.test.cjs` checks both supported roles, administrator/designer
login, health and user/showroom/customer/order reads, plus representative
payment and installment data.

Use public Make targets. API tests that write data remain approval-gated even
when their database is disposable. Contract generation from an already
approved schema does not connect to a database and needs no database approval.
