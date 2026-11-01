# API verification

Regenerate contracts after backend source changes:

```sh
pnpm api:generate
pnpm context:summary
```

Inspect targeted generated diffs and affected consumers rather than loading the
complete OpenAPI document or generated frontend schema. Run non-database
controller tests when they cover the change. For example, after building the
backend, the customer-page contract test uses a real controller, validation and
session guard with an in-memory Prisma substitute:

```sh
pnpm --filter @promebel/backend exec node --test test/customers-page.test.cjs
```

Database-backed API verification requires explicit approval before execution:

| Command                      | Effect                                                                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make verify SCOPE=api`      | Creates disposable PostgreSQL, applies existing migrations, regenerates contracts, checks the backend and runs API tests that write fixtures; removes the cluster afterwards. |
| `make verify SCOPE=test-api` | Writes API fixtures to an already migrated `TEST_DATABASE_URL` ending in `_test`.                                                                                             |
| `make verify SCOPE=e2e`      | Writes users, orders and sessions through a dedicated test API.                                                                                                               |
| `make verify SCOPE=local`    | Runs the complete local database, API and real-backend browser workflow in a disposable cluster.                                                                              |
| `make verify SCOPE=docker`   | Builds and verifies an isolated stack with a disposable PostgreSQL volume.                                                                                                    |

Use public Make targets. API tests that write data remain approval-gated even
when their database is disposable. Contract generation from an already
approved schema does not connect to a database and needs no database approval.
