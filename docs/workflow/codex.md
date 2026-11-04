# Codex efficiency

## Tasks and context

Keep one independently reviewable deliverable per conversation. Continue for
corrections to that deliverable. Start a new conversation for a separate feature,
library migration or operational task; do not split a coherent fix just to make
the transcript shorter. At a stable checkpoint in a long task, use `/compact`
if the active client's command menu supports it. It does not refund prior usage.

Carry only this handoff into a new conversation:

```text
Outcome and acceptance criteria:
Relevant files:
Decisions and compatibility constraints:
Checks already passed (and source state they covered):
Remaining work:
Runtime/deployment state:
Database approval scope:
```

Search the affected directory/symbol with `rg`, then read selected ranges.
Widen only when evidence requires it. Do not search both a directory and its
parent in the same command. Reuse established facts within a task; reread when
files, scope or evidence change. Keep failed-patch retries local: correct format
or anchors and use one patch operation per target instead of regenerating an
entire refactor. Do not reuse stale source after a failed or concurrent edit.

## Model and integration experiments

Keep the existing medium-effort baseline initially. For a routine lookup,
documentation edit or isolated fix, trial the same model at low effort:

```sh
codex -c 'model_reasoning_effort="low"'
```

Use the app's model controls when working there; verify active settings rather
than assuming a bundled CLI and app share runtime versions. Use medium for
ordinary cross-layer work, and consider high for difficult concurrency,
authorization, migration or diagnosis tasks. Escalate after a demonstrated gap.
Keep acceptance criteria and verification unchanged between comparisons.

Record comparable tasks using the following fields; compare accepted outcomes,
not tokens alone. Account allowance comes from the usage dashboard, not a token
formula. Only the account holder can supply dashboard evidence when unavailable
to the agent. Do not claim a percentage saving without measured results.

| Task/category               | Model/effort | Input/cached/output | Calls/retries | Checks/time | Accepted/corrections/regressions | Dashboard allowance delta |
| --------------------------- | ------------ | ------------------- | ------------- | ----------- | -------------------------------- | ------------------------- |
| Fill from observed evidence |              |                     |               |             |                                  |                           |

The project config already disables six artifact plugins. Keep browser/image
inspection for required visual verification. Test any additional project-scoped
integration change one at a time, checking fresh-session discovery and task
completion; do not uninstall global integrations or edit generated runtime
configuration to simulate a project override. Cached plugin files do not prove
that their entire contents are loaded into every request.

Keep the existing explicit-only working-tree review and independent-pass count.
Before adopting fewer passes for small changes, compare confirmed findings,
missed defects and usage on representative deltas. This process guide does not
authorize running that review. Do not launch agents just to collect benchmarks.

## Local usage report

```sh
pnpm codex:usage --since 2026-11-01 --limit 5
pnpm codex:usage --project /path/to/project --json
```

The reporter reads JSONL rollouts under `${CODEX_HOME:-~/.codex}/sessions`.
Override with `--codex-home PATH`. It streams logs without changing them or
opening the CRM database. It outputs session IDs, directories, model/effort and
counters, never prompts, conversation titles, reasoning text, or tool contents.
Keep reports local unless sharing is explicitly intended.

Project selection includes the given directory and descendants, not siblings
or ancestors. Use the former checkout root explicitly for historical sessions
created before a move. `--since` filters session start dates at midnight UTC,
not individual requests or a billing window. `--limit` limits text detail;
JSON includes all selected sessions. The current active session can change
while read; treat each run as a snapshot.

Request usage records are summed once and compared with the final thread
counter when available. Cumulative token-count events are used only as a
fallback, never added together. Root, spawned, guardian and other activity are
separate. Spawned activity is not assumed to be review work. Cached input is
part of input; reasoning is part of output. Duplicate session files retain the
snapshot with the largest recorded total and produce a warning. Forked history
may overlap even across different IDs: these are local trace totals, not unique
billed requests. Missing/invalid counters and incomplete JSONL produce warnings
or missing measurements; filesystem errors stop the report.

Use the report alongside check durations and account dashboard evidence.
It cannot establish subscription allowance, pricing, work on other devices,
cloud activity absent from local logs, or the quality of a completed task.
