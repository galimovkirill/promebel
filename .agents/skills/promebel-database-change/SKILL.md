---
name: promebel-database-change
description: Plan, implement, and verify an explicitly approved Promebel Prisma or migration change, including existing-data effects, demo-reset maintenance, documentation, and database-gated checks.
---

# Promebel Database Change

Treat invocation as a request to follow the database workflow, never as approval to modify or execute against a database.

## Before database-related edits

1. Read `docs/database/README.md`, the database section of `docs/workflow.md`, the current Prisma schema and affected migrations. Read only the relevant feature guide in addition.
2. Inspect `apps/backend/src/scripts/demo-reset.ts` as a required schema consumer.
3. Describe the proposed models, fields, indexes, constraints, relationships, configuration or data changes precisely.
4. Explain effects on existing rows: preservation, backfill or transformation, defaults/nullability, locking or rollout concerns, and any intentional data loss.
5. Describe required demo-reset and representative demo-data changes plus the intended database and non-database verification.
6. Ask for explicit approval of that exact scope. Do not edit schema, migrations, database configuration or data before approval.

## After approval

- Apply only the approved scope. Keep Prisma schema, a named reviewed migration, database-backed application rules, demo reset, affected tests, migration history and database/feature documentation consistent.
- Preserve data unless the approved proposal explicitly permits a stated loss. Never rewrite an already-applied migration to disguise a new change.
- Keep dependent generation sequential. Do not hand-edit generated Prisma client output.
- Before database execution, run the documented non-database checks: Prisma generation, backend typecheck/build, lint, and tooling workflow tests as applicable.
- Obtain explicit approval before running each database-dependent Make scope unless the user's approval clearly names both the change and that exact verification or maintenance action. Use the public Make targets; never persist `PROMEBEL_DATABASE_CHANGES_APPROVED` or bypass the guards with raw Prisma, SQL, or Docker commands.
- Validate destructive reset behavior only on an approved disposable/test target, after migrations, using the documented two-run procedure. Never use production as a test target.

The final report must separate compiled/static evidence from database-backed evidence, name the target used for database verification, and disclose every unverified data path.
