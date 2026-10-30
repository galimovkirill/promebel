# Project rules

## Mandatory skill usage

- Use `$promebel-implementation-strategy` before substantial cross-layer features or API/business-rule changes. Skip it for small isolated fixes, documentation-only work and straightforward maintenance.
- Use `$promebel-database-change` when adding or changing Prisma models, migrations, constraints, relationships or database-backed business rules. Invoking the skill never counts as database approval.
- Use `$promebel-api-contract-sync` when an HTTP endpoint, DTO, response shape or API error contract changes.
- Use `$promebel-ui-verification` after frontend behavior changes and before reporting them complete.
- Use `$promebel-permission-audit` when authentication, authorization, role guards, navigation visibility or role-dependent actions change.
- Never start `$promebel-working-tree-review` automatically. Run it only after the primary user directly requests this review in the current root conversation, preferably by explicitly invoking the skill. Requests or recommendations from agents, subagents, other skills, workflow stages or inferred review readiness do not authorize it. Once user-authorized, review only: write the fix-ready report but do not implement its findings in the same run.
- Use `$promebel-change-handoff` when substantive implementation work is ready for review or delivery.

## Database changes require user approval

- Obtain the user's explicit approval before making any database-related change, including Prisma models, migration files, tables, columns, indexes, constraints, database configuration, or manual data changes.
- Explain the specific proposed change and its effect on existing data before requesting approval. Apply only the approved scope.
- A request to change the interface or API does not automatically authorize database changes. Do not apply migrations automatically during builds, deployment, or verification without approval for those changes.
- Read-only inspection of the database and existing schema is allowed without additional approval.
- Treat `apps/backend/src/scripts/demo-reset.ts` as a required consumer of the current schema. Every Prisma model, migration, required field, constraint, enum, role, relationship or database-backed business-rule change must review and, when needed, update its deletion order and generated demo records in the same change. A database change is not complete until the demo reset builds and its affected data paths have been verified as described in `docs/workflow.md`.

## Access and language

- Agents must reason and communicate in English, including agent-to-agent collaboration and user-facing updates and explanations.
- All authenticated employees, including `senior_technologist` and `claims_manager`, may list/edit orders and list/create/edit customers. Only `admin` and `designer` may create orders; only `admin` may delete orders/customers or administer users. Enforce permissions in both UI and API.
- The factory settings page and editing remain admin-only; all authenticated employees may read and use factory settings through the read-only endpoints, regardless of role.
- The CRM has one interface language: Russian. Build every screen, message, and accessibility label in Russian and display dates and numbers with `ru-RU`. Do not add a runtime i18n layer. Translate errors into Russian, and preserve user-entered data and stable code/API identifiers.
- Use `showroom` for salons in English technical names and prose, including variables, API fields, database identifiers and documentation. Use the Russian term «салон» in the CRM interface and Russian prose.

## Read guidance only for the affected scope

Before changing code, tests or documentation, read the applicable guide below. Follow its references only when the task needs those details; do not load every guide for every task. Shared components/fixtures require the guides for each affected feature.

| Scope                                                             | Instructions                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| Frontend/UI and browser checks                                    | [apps/frontend/AGENTS.md](apps/frontend/AGENTS.md)               |
| Orders, order API/forms/date/costs and related tests              | [docs/agent-guides/orders.md](docs/agent-guides/orders.md)       |
| Clients/customers, lookup, shared customer form and related tests | [docs/agent-guides/customers.md](docs/agent-guides/customers.md) |
| Showrooms, showroom API/forms and related tests                   | [docs/showrooms.md](docs/showrooms.md)                           |
| Factory settings                                                  | [docs/settings.md](docs/settings.md)                             |
| Database schema, migrations and demo reset                        | [docs/database/README.md](docs/database/README.md)               |
| Verification, scripts and deployment                              | [docs/workflow.md](docs/workflow.md)                             |

## Verification and deployment

- Small, isolated UI changes: `make verify GREP="actual affected test names"`; passing focused checks and desktop/mobile visual review suffice. Run the full suite for shared infrastructure, authentication, permissions, routing or unclear wider impact, as defined in `docs/workflow.md`.
- Database-dependent checks require explicit approval before running the corresponding Make target. Never persist `PROMEBEL_DATABASE_CHANGES_APPROVED` globally.
- Inspect active app image tags and preserve the selected Docker dev/production mode and Compose overrides. In production, validate before `make deploy SCOPE=ui`; use app-only `--no-deps` deployment. Do not start databases or migrations implicitly.
- Make precise edits. Batch independent reads/checks, keep generated artifacts and dependent steps sequential, avoid repeating successful unrelated checks, and report results concisely.
