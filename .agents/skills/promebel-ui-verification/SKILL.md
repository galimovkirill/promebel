---
name: promebel-ui-verification
description: Verify Promebel frontend behavior with appropriate browser coverage and desktop/mobile visual review.
---

# Promebel UI Verification

Read `apps/frontend/AGENTS.md` and `docs/workflow/ui.md` unless already available
and current. Inspect the diff, context summary and actual test titles.

Use focused `make verify GREP="..."` for isolated changes with matching coverage.
Use full `make verify` for shared-impact changes or uncertain coverage under the
UI guide. Keep desktop and mobile enabled initially; broaden when evidence
shows wider impact.

The Make target includes static safeguards. After browser-only failures, rerun
affected Playwright cases directly while successful static checks still cover
the current patch. Fix environmental failures before repeating the same launch.

Inspect affected images listed in `test-results/ui/artifacts.md` for layout,
clipping, control visibility, Russian text, errors and accessible labels.
Passing tests without required visual review are incomplete. Do not start a
backend/database or run database-dependent scopes through this workflow.

Report commands, matched coverage, viewports, visual findings, failures and gaps.
