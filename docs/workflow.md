# Verification and deployment workflow

Choose the smallest guide that matches the changed behavior. Database approval
in [AGENTS.md](../AGENTS.md) applies to disposable verification databases and
maintenance commands as well as the working CRM.

| Scope                                | Guide                                         | Public entry points                                            |
| ------------------------------------ | --------------------------------------------- | -------------------------------------------------------------- |
| Frontend behavior and browser checks | [UI verification](workflow/ui.md)             | `make verify [GREP="test title"]`                              |
| HTTP contracts and backend behavior  | [API verification](workflow/api.md)           | `make verify SCOPE=backend` (no DB), `SCOPE=api` (DB approval) |
| Schema, migrations and demo reset    | [Database verification](workflow/database.md) | `make verify SCOPE=db`, `make db ...`                          |
| Packaging and application startup    | [Deployment](workflow/deployment.md)          | `make deploy ...`, `make docker ...`                           |

Read only the applicable guide. For a cross-layer change, combine the relevant
guides but do not load unrelated deployment or database material.

For conversation boundaries, model experiments and local usage reports, read
[Codex efficiency](workflow/codex.md) only when managing the development process.

## Module and test map

Paths below are relative to `apps/frontend/src/features`, `apps/backend/src/modules`,
`tests/ui` and `apps/backend/test`, respectively. Select by changed behavior;
the map is a starting point, not proof that other consumers are unaffected.

| Behavior                        | Frontend                                             | Backend                                          | UI suite                                          | Backend suite                                                      |
| ------------------------------- | ---------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------ |
| Orders, costs, contracts        | `orders`                                             | `orders`, `payments`, `documents`, `attachments` | `orders.spec.ts`, `order-delivery.spec.ts`        | `orders.test.cjs`, `attachments.test.cjs` (DB)                     |
| Customers and nested creation   | `clients`, `customers`, `orders/customer-select.tsx` | `customers`                                      | `clients.spec.ts`, `customers.spec.ts`            | `customers-page.test.cjs` (in memory); `orders.test.cjs` (DB)      |
| Factory settings                | `settings`                                           | `settings`                                       | `settings.spec.ts`                                | `assembly-settings.test.cjs` (in memory); `settings.test.cjs` (DB) |
| Personal statistics             | `statistics`                                         | `statistics`                                     | `statistics.spec.ts`                              | `statistics.test.cjs` (in memory)                                  |
| Company analytics overview      | `analytics`; also `src/auth`, `src/app`              | `statistics`                                     | `analytics.spec.ts`; navigation/session coverage  | `statistics.test.cjs` (in memory)                                  |
| Showrooms                       | `showrooms`                                          | `showrooms`                                      | `showrooms.spec.ts`                               | `showrooms.test.cjs` (DB)                                          |
| Blacklist                       | `blacklist`                                          | `blacklist`                                      | `blacklist.spec.ts`, `blacklist-requests.spec.ts` | `blacklist-access.test.cjs` (in memory); `blacklist.test.cjs` (DB) |
| Sessions, users and permissions | `login`, `users`; also `src/auth`, `src/app`         | `auth`, `users`                                  | `session.spec.ts`, `roles.spec.ts`                | `auth-users.test.cjs` (DB)                                         |

Shared browser fixtures: `tests/ui/fixtures.ts`. Browser suites use in-memory API
fixtures. Runtime configuration: `config.test.cjs` (no DB). Tooling tests:
`tests/tooling/*.test.mjs` (no DB). Schema/data checks remain in the database guide.

## Context-efficient inspection

Start with `pnpm context:summary` for a compact changed-file, test-title and API
route summary. Use `pnpm context:summary --staged` for the index. Inspect
symbols, selected ranges and generated diffs before opening complete files.
The summary lists changed titles and literal routes, not every relevant existing
test or transitive consumer. Search actual test names before selecting coverage.
In particular, review targeted diffs for `docs/api/openapi.json` and
`apps/frontend/src/api/schema.d.ts`; never load either generated file in full
merely to confirm regeneration.

## Execution order and reporting

Review the precise patch. Run independent checks together when they do not
modify shared generated artifacts or compete for servers or ports. Keep
generation, edits, dependent checks, approval gates and deployment sequential.

Classify failed checks before retrying. Missing dependencies need the pinned
install in the correct host/container; localhost `EPERM` needs an allowed
execution context, not a source workaround. Do not repeat a known environmental
failure unchanged. After a browser-only failure, use the focused rerun in the UI
guide while successful static checks remain applicable to the current patch.

The final report states the changed behavior, where it is available, exact
checks and outcomes, visual review performed, database scope, and every
unverified path. Do not claim evidence that was not observed.
