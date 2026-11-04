---
name: promebel-change-handoff
description: Prepare the evidence-based handoff for a substantive completed Promebel change, including behavior, database scope, verification, visual review, and unresolved risks.
---

# Promebel Change Handoff

Inspect the current status and diff without modifying the implementation. Distinguish pre-existing user changes from work performed in the task.
Reuse recorded verification evidence while it covers the current patch; do not
rerun checks or reload feature guides solely to compose the handoff. When moving
to a new deliverable, use the compact transfer fields in `docs/workflow/codex.md`.

Prepare a concise handoff containing:

- the user-visible or API behavior changed and where it is available;
- the main implementation areas, without dumping a file inventory;
- database changes and their explicit approval scope, or an explicit statement that none were made;
- exact verification commands and outcomes;
- desktop/mobile visual review performed for UI work;
- database target and reset/migration evidence when database checks actually ran;
- failures, skipped checks and remaining risks or follow-up work.

Never claim a check, screenshot review, migration, deployment, or data-preservation result that was not observed. Do not treat a build as proof of database constraint or reset compatibility. Do not commit, push, create a PR, deploy, or mutate external systems unless the user explicitly requests that action.

When requested, append a Conventional Commit-style title, branch-name suggestion, and PR description derived from the actual diff and evidence. Keep stable technical identifiers in English and user-facing CRM wording in Russian.
