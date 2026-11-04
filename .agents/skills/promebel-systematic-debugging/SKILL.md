---
name: promebel-systematic-debugging
description: Reproduce and diagnose nontrivial Promebel failures, test root-cause hypotheses across frontend, API, backend and DB, then apply a minimal fix and regression verification. Skip obvious isolated corrections.
---

# Promebel Systematic Debugging

Use for uncertain causes, recurring failures or behavior crossing application
layers. Scale the investigation to the problem. For diagnosis-only requests,
report the cause and proposed correction without editing the implementation.

## Establish the failure

- Read only affected guides selected by the root `AGENTS.md` and inspect status;
  preserve unrelated changes. Record expected versus actual behavior, a minimal
  reproduction, relevant input/state, employee role, and frequency.
- Confirm the failing runtime and source/build. For stale UI, missing endpoints
  or container dependencies, use `docs/workflow/deployment.md` before changing
  application logic. Distinguish environment failures from product defects.
- Reproduce through the smallest safe test or request. Reproduction that writes
  database records or runs database-dependent checks needs explicit approval,
  including on disposable databases. Do not reproduce destructive failures on
  production. If reproduction is unavailable, record the missing evidence and
  distinguish observations from hypotheses.

## Find and test the cause

- Inspect relevant logs, stack traces, request/response status and payload shape,
  and recent diffs. Use bounded time ranges and redact credentials, session data
  and personal information. Do not dump entire logs or environments.
- Trace only implicated boundaries: frontend state/client request → API route,
  session/role guard and DTO validation → service/serialization → Prisma/query,
  transaction or constraint. Compare expected and observed values to locate the
  first divergence; do not assume the layer displaying an error caused it.
- State a falsifiable hypothesis and the observation that would confirm or
  reject it. Test one discriminating change or probe at a time using existing
  fixtures or read-only inspection where possible. A database mutation or
  configuration change still requires the database workflow and approval.
- Follow evidence when a hypothesis fails. Do not stack speculative fixes or
  repeat unchanged commands without new information. If progress needs missing
  logs, access or a product decision, report what is established and request
  that specific input. Do not claim an unconfirmed cause as proven.

## Fix and verify

- When implementation is requested and the cause is supported, correct the
  responsible boundary with the smallest sufficient change. Preserve existing
  data, permissions, API compatibility and Russian UI errors. Avoid unrelated
  refactoring and remove temporary diagnostic changes.
- Reuse the root-mandated API, database, permission and UI skills when their
  triggers apply. Debugging does not authorize schema/data changes, deployment
  or an independent working-tree review.
- Add or adapt a focused regression case for the reproduced failure when
  feasible. Demonstrate failure before the fix and success after it where
  possible; disclose when either was not observed. Cover affected adjacent
  error/permission paths, and broaden checks only when evidence requires it.
  Select commands through `docs/workflow.md`; passing in-memory fixtures does
  not establish actual database constraints or deployed behavior.

Report the reproduction, supported cause and evidence, minimal correction,
regression checks/outcomes, and remaining uncertainty or unverified layers.
