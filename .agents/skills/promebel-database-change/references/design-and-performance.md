# Database design, query performance and transactions

Read only the section relevant to the requested change. The skill entrypoint
and `docs/workflow/database.md` retain approval and execution boundaries.

## Schema and integrity

- Define ownership, cardinality, keys, null/default semantics, delete behavior
  and invariants from existing business rules. Use appropriate PostgreSQL types
  and existing decimal/date conventions; avoid duplicating derived values
  without a consistency strategy.
- Inspect Prisma models and committed SQL together: checks, triggers, deferred
  constraints and indexes may not be fully represented by Prisma declarations.
  Preserve database enforcement as well as application validation.
- Before adding required/unique/check/foreign-key constraints, identify existing
  rows that would violate them using read-only inspection. Propose explicit
  backfill, duplicate handling and validation; do not silently delete or rewrite
  incompatible data.
- Plan migration order and application compatibility during rollout. Explain
  table size, locking/rewrite risks, failure recovery and backup needs. Prefer
  staged changes when required to preserve availability/data; do not blindly
  reverse a migration or edit applied history. Include demo-reset implications
  through the existing workflow.

## Queries and indexes

- Locate the actual Prisma/raw SQL call and caller. Record filters, joins,
  ordering, pagination, selected columns, query count and representative data
  size/distribution. Check N+1 access, excessive fetching and repeated scans
  before proposing indexes. Retain query parameters safely; avoid logging
  credentials or personal data.
- Compare query plans and measured timings for equivalent inputs and targets
  when available. Distinguish planner cost estimates from elapsed time and
  disclose tiny fixtures, cache differences or missing representative data.
  Do not claim improvement from code appearance or an index existing alone.
- `EXPLAIN ANALYZE` executes its statement. Writes and functions with side
  effects remain subject to approval; rollback is not a universal safety net
  for sequences or external effects. Do not run unbounded profiling or stress
  tests on production. Changing statistics/configuration or running maintenance
  is a database operation, not implicit permission from a profiling request.
- Relate candidate indexes to actual predicates, join keys and sort order.
  Inspect existing indexes before adding overlapping ones. Explain selectivity,
  storage/write costs and migration locking. Use specialized or partial indexes
  only when the workload justifies them; a sequential scan is not itself a bug.
- Preserve role filters, stable pagination/tie ordering, totals, null handling
  and decimal/date serialization. Parameterize raw SQL using established Prisma
  patterns; never trade injection safety or correct results for speed.
- Verify result equivalence and compare the same workload before/after. Report
  both observed gains and unmeasured paths. Coordinate necessary index/schema
  changes with the approved migration and reset workflow.

## Transactions and concurrency

- Define which reads, checks and writes must succeed atomically. Identify races
  such as stale-version overwrites, duplicate payments, inconsistent aggregates
  or conflicting deletes before selecting a transaction strategy.
- Inspect `apps/backend/src/common/prisma-transaction.ts` and affected callers
  when serializable transactions or Prisma error handling are involved. Reuse
  established helpers rather than adding competing retry loops. Preserve
  optimistic versions and integrity constraints; wrapping operations in a
  transaction alone does not prove the required isolation.
- Choose isolation and row locking for the invariant; do not globally raise
  isolation or add locks without evidence. Keep transactions short, access
  shared rows in a consistent order and handle affected-row counts/conflicts
  explicitly. Use the transaction client for all operations in the atomic unit.
- Retry only recognized transient failures with a bounded policy, replaying the
  whole transaction. Check that replay is safe. Do not retry validation,
  authorization or permanent constraint errors blindly.
- Network calls, document generation and filesystem effects are not rolled
  back with the database and may repeat on transaction retries. Keep them
  outside the retryable unit or design explicit idempotency/recovery; do not
  introduce an outbox or new schema without a demonstrated need and approval.
- Use approved real-database regression checks for interleaving, rollback,
  optimistic conflicts, duplicate submissions and retry exhaustion as relevant.
  In-memory substitutes can verify orchestration but not actual isolation,
  locks or deferred constraints. Use `$promebel-test-engineering` when test
  design is nontrivial.

Consult PostgreSQL documentation matching the deployed version when needed:
[query plans and execution](https://www.postgresql.org/docs/17/using-explain.html)
and [transaction isolation](https://www.postgresql.org/docs/17/transaction-iso.html).
