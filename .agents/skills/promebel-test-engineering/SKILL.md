---
name: promebel-test-engineering
description: Design Promebel unit, integration and E2E coverage using existing test tools; select test levels, identify edge cases and verify regressions. Use for test strategy, coverage gaps or nontrivial regression cases; skip mechanical test updates.
---

# Promebel Test Engineering

Inspect the changed behavior, acceptance criteria, existing tests and shared
fixtures. Read only affected feature guides and `docs/workflow.md`; preserve
pre-existing changes. For test-design or audit-only requests, propose coverage
without changing implementation. Do not add tests for low-impact reversible
edits solely for ceremony.

## Choose the level and existing tools

Select the smallest level that can expose the failure. Combine levels when
different boundaries need evidence; do not duplicate every scenario in every
suite. Reuse project tooling instead of introducing another runner.

| Level                       | Existing tools and locations                                                                                                                 | Appropriate evidence                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Unit                        | `node:test` and `node:assert/strict`; backend CJS tests in `apps/backend/test` against compiled `dist`, tooling MJS tests in `tests/tooling` | Isolated calculations, normalization and deterministic helpers without network/database dependencies |
| HTTP integration without DB | `node:test`, Supertest, real Nest controllers/services/validation/guards with in-memory Prisma substitutes in `apps/backend/test`            | DTO bounds, serialization, error contracts, pagination and allowed/denied requests                   |
| UI interaction without DB   | Playwright in `tests/ui`, `tests/ui/fixtures.ts`, `playwright.ui.config.ts`                                                                  | Forms, drafts, loading/error recovery and Russian UI behavior on desktop/mobile                      |
| Database integration        | Existing backend API/migration suites and database workflow                                                                                  | Real constraints, SQL behavior, transaction rollback, concurrency and data preservation              |
| E2E with real backend       | Playwright in `tests/e2e`, `playwright.config.ts`                                                                                            | Critical browser → API → backend → database workflows requiring actual persistence                   |

Classify by actual dependencies, not filenames. A mocked Prisma call does not
verify PostgreSQL behavior; UI fixtures do not prove backend enforcement.
Inspect existing coverage before adding a new test or shared fixture.

## Design meaningful coverage

- Identify observable invariants and a realistic failure scenario. Choose
  relevant boundaries from the feature contract: omitted/null/blank values,
  zero/min/max and just-outside bounds, money rounding, date/time boundaries,
  empty/paginated results, duplicate submissions and stale-version conflicts.
  Do not invent new business rules to fill a checklist.
- Include applicable failure/recovery and allowed/denied role paths. For UI,
  preserve Russian labels, `ru-RU` formatting and user drafts after errors.
  Use the permission/API/database skills when their root triggers apply.
- Prefer behavior assertions over internal call counts or implementation-shaped
  snapshots unless those details are the contract. Use deterministic data and
  clocks, isolated fixtures and reliable cleanup. Unexpected API fixture calls
  must fail rather than silently succeed.
- For regressions, demonstrate failure on the original behavior and success
  with the fix where feasible; disclose unobserved steps. Do not change expected
  values, skip cases or weaken assertions merely to make a suite pass. If a test
  exposes an uncertain product defect, use `$promebel-systematic-debugging`.
- Use Playwright's locator assertions and condition-based waits. Diagnose flaky
  failures from traces/logs instead of adding arbitrary sleeps or retries.

## Run and report

Use commands from the relevant workflow guide. `pnpm test:tooling` runs tooling
tests; `make verify SCOPE=backend` builds and runs an explicit non-database
allowlist. A new backend suite is not included automatically: inspect its
dependencies, register it in the appropriate verification path, and run it
against current compiled output. Never widen the safe allowlist to all backend
tests. Reuse existing build/static evidence only while it covers current source.

For UI work, invoke `$promebel-ui-verification` for focused/full scope and
required visual inspection. For database integration or real-backend E2E, obtain
explicit approval for the corresponding public Make scope, even with disposable
data. Test creation does not authorize schema/data changes or execution against
the working database. Follow `docs/workflow/database.md` when that scope applies.

Run targeted cases first, broaden when shared impact warrants it, and do not
repeat successful unrelated checks. Report selected levels and why, scenarios
covered, exact commands/outcomes, required visual evidence, and unverified
layers. Distinguish mock-based evidence from real database/E2E evidence.
