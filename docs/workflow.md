# Verification and deployment workflow

Choose the smallest guide that matches the changed behavior. Database approval
in [AGENTS.md](../AGENTS.md) applies to disposable verification databases and
maintenance commands as well as the working CRM.

| Scope                                | Guide                                         | Public entry points                   |
| ------------------------------------ | --------------------------------------------- | ------------------------------------- |
| Frontend behavior and browser checks | [UI verification](workflow/ui.md)             | `make verify [GREP="test title"]`     |
| HTTP contracts and backend behavior  | [API verification](workflow/api.md)           | `make verify SCOPE=api`               |
| Schema, migrations and demo reset    | [Database verification](workflow/database.md) | `make verify SCOPE=db`, `make db ...` |
| Packaging and application startup    | [Deployment](workflow/deployment.md)          | `make deploy ...`, `make docker ...`  |

Read only the applicable guide. For a cross-layer change, combine the relevant
guides but do not load unrelated deployment or database material.

## Context-efficient inspection

Start with `pnpm context:summary` for a compact changed-file, test-title and API
route summary. Use `pnpm context:summary --staged` for the index. Inspect
symbols, selected ranges and generated diffs before opening complete files.
In particular, review targeted diffs for `docs/api/openapi.json` and
`apps/frontend/src/api/schema.d.ts`; never load either generated file in full
merely to confirm regeneration.

## Execution order and reporting

Review the precise patch. Run independent checks together when they do not
modify shared generated artifacts or compete for servers or ports. Keep
generation, edits, dependent checks, approval gates and deployment sequential.

The final report states the changed behavior, where it is available, exact
checks and outcomes, visual review performed, database scope, and every
unverified path. Do not claim evidence that was not observed.
