---
name: promebel-database-change
description: Design and safely evolve Promebel schemas, queries, indexes and transactions, preserving existing data, integrity and demo-reset compatibility. Database changes and gated checks require explicit approval.
---

# Promebel Database Engineering

Treat invocation as a request to follow the database workflow, never as approval
for database changes or gated checks. Read-only inspection is allowed by the
root rules. For analysis-only requests, report findings and proposed changes
without applying them.

## Select the design scope

Read [design and performance guidance](references/design-and-performance.md)
only for the applicable schema, query/index or transaction sections. Base
changes on current Prisma models, committed SQL constraints, actual access
patterns and business invariants; do not redesign unrelated storage.

For performance work, establish a baseline and preserve result semantics.
For transactions, identify the atomic boundary, concurrent failure scenario
and external side effects before selecting isolation, locks or retries.

## Before database-related edits

1. Read `docs/database/README.md`, `docs/workflow/database.md`, the current Prisma schema and affected migrations. Read only the relevant feature guide in addition.
2. Inspect `apps/backend/src/scripts/demo-reset.ts` as a required schema consumer.
3. Describe the proposed models, fields, indexes, constraints, relationships, query/transaction behavior, configuration or data changes precisely. Distinguish application-only query edits from schema or data operations; do not invent a migration when none is needed.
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
For performance changes, include comparable before/after evidence or state that
improvement is unmeasured. For concurrency changes, report observed rollback,
conflict and retry behavior; mocks alone do not prove PostgreSQL guarantees.
