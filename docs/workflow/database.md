# Database verification and maintenance

Before schema, migration, database configuration or data changes, explain the
exact proposal and existing-data effects and obtain explicit user approval.
Approval for an interface or API request is not database approval. Use public
Make targets and never persist `PROMEBEL_DATABASE_CHANGES_APPROVED`.

| Command                                             | Database effect                                                                                                                           |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `make verify SCOPE=db`                              | Creates disposable databases, verifies the SQL baseline, migration/schema agreement and historical-order preservation, then removes them. |
| `make verify SCOPE=api`                             | Creates disposable PostgreSQL and writes API fixtures.                                                                                    |
| `make verify SCOPE=local`                           | Runs the full local database/API/browser workflow in a disposable cluster.                                                                |
| `make verify SCOPE=docker`                          | Initializes and verifies an isolated stack and removes its disposable volume.                                                             |
| `make db ACTION=migrate MIGRATION_NAME=name`        | Generates and applies a named development migration.                                                                                      |
| `make db ACTION=deploy`                             | Applies committed migrations.                                                                                                             |
| `make db ACTION=admin`                              | Creates an administrator.                                                                                                                 |
| `make db ACTION=setup` / `make docker ACTION=setup` | Creates database or Docker connection configuration.                                                                                      |
| `make db ACTION=reset`                              | Deletes all application records and resets identity counters; retains schema and migration history.                                       |
| `make db ACTION=seed`                               | Populates an empty database with deterministic mock data; refuses populated databases without changing records.                           |

Reset and seed default to Docker. Add `MODE=local` to use the local backend connection.
Docker reset uses the existing owner secret in a dedicated maintenance container;
it requires an already running PostgreSQL service and starts no dependencies.
Local reset requires a table-owner connection in `DATABASE_URL` or
`DATABASE_URL_FILE` to truncate tables and restart their identities. Seed uses
the application connection and does not require owner privileges.

Direct Prisma, SQL or Docker commands can bypass repository guards but remain
subject to the same approval rule.

## Demo reset maintenance and verification

Every schema, constraint, enum, role or database-backed business-rule change
must inspect `apps/backend/src/scripts/demo-reset.ts` and the shared
`database-maintenance.ts` helper, and update representative mock data when needed. The data contract is in the
[database guide](../database/README.md#demo-reset-maintenance-contract).

Before approved database execution, run applicable non-database checks:

```sh
make db ACTION=generate
pnpm --filter @promebel/backend typecheck
pnpm --filter @promebel/backend build
pnpm lint
node --test tests/tooling/workflow.test.mjs
```

Validate destructive reset behavior only on an approved disposable or test
target after migrations. Back up targets containing data, then run the reset
and seed twice to prove initial compatibility and populated-data replacement:

```sh
make db ACTION=backup
make db ACTION=reset
make db ACTION=seed
make db ACTION=reset
make db ACTION=seed
```

After each seed, sign in with the new administrator and check health, users,
showrooms, customers and orders. Confirm every role and
representative contract/payment variants.

The API/local verification scopes also check that repeated resets leave every
application table empty and seeding a populated database refuses without changing
the demo records. These checks require separate approval for the Make scope.

A build cannot prove database constraints, triggers or reset compatibility. Report the target and
observed result, and disclose unverified database paths.

Approved local verification detects PostgreSQL tools on `PATH` and in the
standard macOS installer location; `PG_BIN` overrides that lookup. Temporary
clusters never use the working database connection.
