---
name: promebel-ui-verification
description: Select and run the smallest sufficient Promebel frontend verification after UI behavior changes, inspect affected desktop and mobile screenshots, and report coverage and gaps.
---

# Promebel UI Verification

Read `apps/frontend/AGENTS.md` and `docs/workflow/ui.md`, then inspect the compact context summary, diff and browser-test names before choosing scope.

- For an isolated behavior with matching coverage, run `make verify GREP="actual affected test names"`. Choose a pattern that matches the relevant tests; do not use a guessed feature label without checking test titles.
- Run full `make verify` for authentication, permissions, routing, shared application state/providers, shared API infrastructure, common layout/UI libraries, unclear coverage, or evidence of wider impact.
- The Make target already performs static safeguards. After a browser-only failure, rerun the affected Playwright cases directly as documented instead of repeating successful unrelated static checks.
- Keep initial desktop and mobile projects enabled. Use `test-results/ui/artifacts.md` to inspect only the affected images for layout, clipping, control visibility, Russian text, errors and accessibility-relevant labels. A passing test without the required visual review is incomplete.
- UI fixture verification must not start a backend or database. Do not run database-dependent Make scopes through this skill.
- Broaden coverage when the focused run reveals shared impact or misses an important state. Do not run the full suite solely for ceremony.

Report the exact commands and matched cases, viewports reviewed, visual findings, failures fixed, and remaining unverified states.
