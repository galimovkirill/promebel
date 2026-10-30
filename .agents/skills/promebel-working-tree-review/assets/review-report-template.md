# Promebel working-tree review

## Review metadata

| Field                    | Value                                                           |
| ------------------------ | --------------------------------------------------------------- |
| Verdict                  | `FIX REQUIRED`, `NO CONFIRMED FINDINGS`, or `REVIEW INCOMPLETE` |
| Reviewed at              | ISO-8601 timestamp with timezone                                |
| Base commit              | Full `HEAD` SHA                                                 |
| Working-tree fingerprint | SHA-256 digest from the fingerprint script                      |
| Scope                    | Staged, unstaged, and untracked files included in the review    |
| Independent passes       | Count and independence method                                   |
| Verification used        | Commands run, or `Read-only inspection only`                    |
| Limitations              | Missing reviewers, unavailable checks, scope drift, or `None`   |

## Executive result

State whether fixes are required and summarize confirmed findings by priority. Do not describe rejected speculation as work for the fix agent.

## Required fix sequence

| Order | ID        | Priority  | Location            | Summary        | Depends on    |
| ----: | --------- | --------- | ------------------- | -------------- | ------------- |
|     1 | `PRW-001` | `P0`–`P3` | `path/to/file:line` | Concise defect | IDs or `None` |

Priority meanings:

- `P0`: immediate security, irreversible data-loss, or production-outage risk.
- `P1`: merge-blocking correctness, authorization, data-integrity, or compatibility defect.
- `P2`: real functional regression or important missing error/edge-case handling.
- `P3`: bounded low-impact defect or a concrete regression-test gap; never cosmetic style.

Remove the example row when no findings are confirmed.

## Confirmed findings

### PRW-001 — [P1] Imperative, behavior-focused title

- **Status:** Open
- **Confidence:** High or Medium
- **Category:** Correctness, data integrity, permissions, API, UI, compatibility, migration, operations, or tests
- **Location:** `path/to/file:line`
- **Evidence:** Cite the changed logic and relevant base behavior or repository rule.
- **Failure scenario:** Give concrete inputs, state, role, or sequence that triggers the defect.
- **Impact:** Explain the observable consequence and affected users/data.
- **Required correction:** Define the behavioral boundary; avoid prescribing an unnecessary redesign.
- **Acceptance criteria:**
  - [ ] Observable behavior that must hold after the fix.
  - [ ] Required regression case or invariant.
- **Verification:** Exact focused check that should prove the correction.
- **Related findings:** IDs or `None`.

Repeat for each confirmed finding. If none exist, write `No confirmed findings.`

## Coverage and evidence

- List the changed subsystems and critical paths actually inspected.
- List any static, type, unit, browser, or other non-database checks used to confirm findings.
- State database-backed behavior as unverified unless an explicitly approved check actually ran.

## Fix-agent handoff

Use the following as the task for the fixing agent:

> Fix every Open finding in this review document in the listed dependency order. First confirm that the current `HEAD` and working-tree fingerprint still match the review metadata; if they do not, revalidate each finding against the new tree before editing. Preserve unrelated user changes. Implement only evidence-backed corrections and the tests required by the acceptance criteria. Follow all repository approval gates and invoke the applicable Promebel skills for database, API, permission, UI-verification, and final-handoff work. After verification, report each finding as fixed, superseded, or still blocked with evidence. Do not treat this review as authorization for database changes, database-dependent checks, commits, pushes, or deployment.
