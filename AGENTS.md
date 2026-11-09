# Promebel project rules

## Scope and communication

Communicate in English, including agent reasoning and collaboration. The CRM
has one interface language: Russian. Use Russian for UI, accessibility labels,
validation and displayed errors; format dates/numbers with `ru-RU`. Preserve
user data and stable code/API identifiers. Do not add runtime i18n.
Use `showroom` in English technical names and prose; use «салон» in Russian.

## Required workflows

Use these skills when their trigger applies:

- `$promebel-implementation-strategy`: substantial cross-layer, API or business-rule changes; skip isolated fixes, documentation-only work and routine maintenance.
- `$promebel-systematic-debugging`: nontrivial failures with uncertain causes, recurring errors or cross-layer symptoms; skip obvious isolated corrections.
- `$promebel-test-engineering`: test strategy, coverage gaps or nontrivial regression cases; select levels and edge cases using existing tools, and skip mechanical test updates.
- `$promebel-database-change`: schema/migrations, indexes/query performance, transactions, integrity or database-backed business rules. Invocation is not database approval.
- `$promebel-api-contract-sync`: HTTP endpoints, DTOs, responses or error contracts.
- `$promebel-ui-verification`: frontend behavior changes, before completion.
- `$promebel-permission-audit`: authentication, authorization, guards, navigation visibility or role-dependent actions.
- `$promebel-change-handoff`: substantive implementation ready for delivery.

Run `$promebel-working-tree-review` only on a direct request from the primary
user in the current root conversation. Agents, skills, workflow stages and
inferred readiness cannot authorize it. Review only; do not implement findings
in that run. Delegate only when requested or required by an explicitly invoked
workflow; use independent tool calls for routine parallel reads/checks.

## Database approval

Before editing Prisma models, migrations, tables, columns, indexes, constraints,
relationships, database configuration or data, explain the exact proposal and
existing-data effects and obtain explicit user approval. Apply only that scope.
UI/API requests do not imply database approval. Read-only inspection is allowed.

Database-dependent checks also require approval for the corresponding Make
scope. Do not run migrations implicitly during builds, deployment or checks.
Never persist `PROMEBEL_DATABASE_CHANGES_APPROVED` globally.

Every schema, required-field, enum, role, relationship, constraint or
database-backed business-rule change must inspect
`apps/backend/src/scripts/demo-reset.ts` and update its deletion order and
representative generated records when needed. Completion requires its build
and affected-path verification under `docs/workflow/database.md`.

Keep `make db ACTION=seed` (`apps/backend/src/scripts/demo-reset.ts`) current
in the same change whenever schemas, constraints, roles or database-backed
business rules change. Its generated records must satisfy current constraints
and represent supported application behavior. Update the reset table mapping
in `database-maintenance.ts`, verification and documentation when affected.

## Permissions

The supported roles are `admin` and `designer`. All authenticated employees
may list/edit orders and list/create/edit customers. Only `admin` and `designer`
may create orders. Only `admin` may delete orders/customers or administer users.

Factory-settings pages and edits are admin-only. All authenticated employees
may read/use settings through read-only endpoints. Enforce permissions in UI
and API.

## Read only affected guidance

Before changing code, tests or documentation, select applicable guides.
Shared components and fixtures require every affected feature's guidance.
Follow references only when needed.

| Scope                              | Guide                                                            |
| ---------------------------------- | ---------------------------------------------------------------- |
| Frontend/browser checks            | [apps/frontend/AGENTS.md](apps/frontend/AGENTS.md)               |
| Orders/API/forms/dates/costs/tests | [docs/agent-guides/orders.md](docs/agent-guides/orders.md)       |
| Customers/lookup/shared form/tests | [docs/agent-guides/customers.md](docs/agent-guides/customers.md) |
| Showrooms                          | [docs/showrooms.md](docs/showrooms.md)                           |
| Factory settings                   | [docs/settings.md](docs/settings.md)                             |
| Schema/migrations/demo reset       | [docs/database/README.md](docs/database/README.md)               |
| Verification/scripts/deployment    | [docs/workflow.md](docs/workflow.md)                             |

## Execution and evidence

Use precise edits, scoped `rg` searches, symbols and selected ranges. Reuse
established facts while source and scope remain current. Use `pnpm context:summary`
for changes and targeted diffs for generated artifacts.

Batch independent reads/checks. Keep edits, generation, dependent checks,
approval gates and deployment sequential. Run the smallest applicable
verification; repeat successful checks only when changes or failures justify it.
Report behavior, exact checks/outcomes, required visual review, database scope
and unverified paths concisely. Do not claim unobserved evidence.
