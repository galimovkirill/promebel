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
| `make db ACTION=reset`                              | Replaces every application record with deterministic demo data while retaining schema and migration history.                              |

Direct Prisma, SQL or Docker commands can bypass repository guards but remain
subject to the same approval rule.

## Demo reset maintenance and verification

Every schema, constraint, enum, role or database-backed business-rule change
must inspect `apps/backend/src/scripts/demo-reset.ts` and update its deletion
order and representative demo data when needed. The data contract is in the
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
twice to prove initial compatibility and populated-data replacement:

```sh
make db ACTION=backup
make db ACTION=reset
make db ACTION=reset
```

After each run, sign in with the new administrator and check health, users,
showrooms, customers, orders and statistics. Confirm every role and
representative contract/payment variants. A build cannot prove database
constraints, triggers or foreign-key deletion order. Report the target and
observed result, and disclose unverified database paths.

Approved local verification detects PostgreSQL tools on `PATH` and in the
standard macOS installer location; `PG_BIN` overrides that lookup. Temporary
clusters never use the working database connection.
