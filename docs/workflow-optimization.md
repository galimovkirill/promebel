# Workflow optimization checklist

The improvements below are implemented in the [scoped workflow](workflow.md). The verification and deployment commands are available in `package.json`. This checklist follows the database approval and Russian interface rules in [AGENTS.md](../AGENTS.md).

- [x] **Separate verification by scope.** Introduce independent `verify:ui`, `verify:api` and `verify:db` workflows. UI verification must run without PostgreSQL, backend startup, migrations or database fixtures. Completion: the UI command succeeds with no database connection configured, and database-dependent commands clearly describe their effects before execution.

- [x] **Apply the database approval rule to tooling and deployment.** Identify commands that change Prisma models, migration files, database configuration or data, including commands that initialize disposable test databases. Document their approval requirements and make database-changing steps explicit opt-ins. Completion: the default UI workflow cannot invoke them; any opt-in is used only after the user's explicit approval for the specific database changes. A command-line flag does not replace that approval.

- [x] **Make UI browser checks reusable.** Move the useful checks from the temporary icon-verification script into a maintained browser workflow with in-memory API fixtures. Cover Russian labels and tooltips, important error states, role visibility, modal opening/cancellation and compact layout. Fail unexpected API calls so fixtures cannot fall through to a real backend. Completion: the checks run for admin, designer and technologist without database access or a temporary script.

- [x] **Choose relevant checks before running them.** Define the default checks for each task: frontend type checking, linting and focused browser checks for UI work; API contract generation and relevant API tests for endpoint changes; migration/data-preservation checks for approved database work. Expand verification when shared code changes, failures or unresolved concerns justify it. Completion: task reports state which checks ran and their scope, without rerunning unrelated suites by default.

- [x] **Verify edits and appearance before packaging.** Make patches using the affected component, field or column as context rather than matching shared values. Review the changed files, then inspect the affected screen at desktop and mobile sizes before building Docker images. Completion: checks catch edits to the wrong element, unwanted wrapping and oversized action columns; browser checks are updated alongside UI changes.

- [x] **Build and deploy only affected services after validation.** Package the final validated frontend once, then deploy it with `--no-deps` for UI-only tasks, preserving the project's Compose overrides. Keep backend updates and approved migration execution separate and explicit. Completion: a UI deployment updates only the frontend, leaves database-related services untouched and serves the page successfully; an unchanged image need not recreate its container. Rebuild when source changes or a failure requires it.

- [x] **Parallelize independent work.** Batch independent source reads and run independent checks together when they do not compete for generated files, build outputs, ports or databases. Keep edits, dependent steps, approvals and deployment sequential. Completion: the workflow avoids duplicate builds and generation races while still inspecting every check result.

- [x] **Keep progress and completion reports concise.** Report meaningful findings, remaining uncertainty and the next check, rather than narrating tool calls. The final report should state what changed, where it is available, what was verified and any remaining limitation. Completion: the user can assess the outcome without reading intermediate messages or raw logs.

## Validation

- `pnpm verify:ui`: passed frontend/UI-test types, focused lint/format checks, tooling safeguards and 12 browser scenarios across desktop/mobile with English locale and a non-Moscow timezone. API fixtures were entirely in memory.
- `pnpm test:tooling`: 12 checks passed, including refusal before database setup, acknowledgement propagation to a safe local child, frontend-only deployment planning and rejection of unsupported Compose options.
- `pnpm verify:db --allow-database-changes`: passed standalone SQL, schema agreement and historical migration preservation.
- `pnpm verify:api --allow-database-changes`: 28 API tests passed; backend compilation ran once, with no frontend build or browser suite.
- The user approved only disposable test databases for the API/database runs. Temporary clusters were removed; the working CRM database and migration files were not modified.
- Full local and Docker integration suites were not rerun for this tooling change. Their approval gates were checked; they remain explicit opt-in workflows.

- `pnpm deploy:ui`: completed a single frontend build and `up --no-deps --wait frontend`, retaining the DBeaver override. The unchanged image was reused, and frontend health and the orders route returned HTTP 200. No backend/database/migration service was started.
