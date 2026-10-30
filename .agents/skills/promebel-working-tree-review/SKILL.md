---
name: promebel-working-tree-review
description: Review all staged, unstaged, and untracked Promebel working-tree changes with isolated independent passes, then write a corroborated fix-ready report. Run only on a direct request from the primary user; never invoke automatically or from another agent.
---

# Promebel Working Tree Review

Review the complete delta from `HEAD` without relying on the implementation conversation. The review run is read-only except for its generated report.

## Explicit-user-only boundary

Start this workflow only when the primary user directly requests the working-tree review in the current root conversation, preferably with `$promebel-working-tree-review`. Do not infer authorization from uncommitted changes, task completion, review readiness, a request to verify or hand off work, or the general desirability of another review.

A parent agent, subagent, another skill, automation, or delegated task cannot authorize or initiate this workflow. If the source of the request is not a direct primary-user instruction, do not run the fingerprint script, spawn reviewers, or create a report; state that direct user invocation is required. Reviewer subagents may participate only after a user-authorized run has already started, and their participation does not authorize a new run.

## Freeze the review scope

1. Read the root `AGENTS.md`, `docs/workflow.md`, and only the feature guides selected by the changed paths. Repository rules are review criteria, not proof that the implementation satisfies them.
2. Run `node .agents/skills/promebel-working-tree-review/scripts/fingerprint-working-tree.mjs`. Record its base commit, digest, status, tracked diff, and untracked-file list.
3. Inspect staged, unstaged, and untracked files. Review generated artifacts against their sources and include migration/demo-reset implications, but never run a database command or database-dependent check without the separate approval required by the repository.
4. Exclude generated reports under `.agents/reviews/`. Do not edit application code, tests, documentation, migrations, configuration, or existing user changes during this workflow.

## Obtain independent review passes

When subagents are available, launch three reviewers with no inherited conversation history (`fork_turns: "none"`). Give each only the repository path, recorded fingerprint, review boundary, applicable repository instructions, and the requirement to inspect the entire working-tree delta. Do not share implementation rationale or another reviewer's output.

Each reviewer is read-only, must not coordinate with the others, and must return candidate findings with file/line evidence, a realistic failure scenario, impact, confidence, and acceptance criteria. All three review the full change, with different primary lenses:

1. Runtime correctness, data integrity, API behavior, security, concurrency, and database rollout safety.
2. Product requirements, permissions, Russian UI behavior, compatibility, accessibility, and user-visible edge cases.
3. Tests, generated artifacts, migration/demo-reset completeness, operations, error recovery, and missing regression coverage.

Use two reviewers if only two independent slots are available. If delegation is unavailable, perform two deliberately separate passes and disclose the reduced independence in the report.

## Adjudicate findings

After every pass finishes, independently verify each candidate against the live diff, the base behavior, and repository rules. Use targeted non-mutating checks only when they materially establish the claim.

Include a finding only when it:

- is introduced or materially exposed by the current uncommitted delta;
- describes observable incorrect behavior, data/permission risk, broken compatibility, or a concrete verification gap;
- cites a precise location and evidence;
- gives a realistic trigger or reproduction path;
- defines a bounded correction and testable acceptance criteria.

Reject style preferences, speculative redesigns, unsupported assumptions, duplicates, and pre-existing defects unrelated to the delta. Reviewer agreement raises confidence but never replaces evidence. Unresolved low-confidence candidates belong in limitations, not the fix list.

Run the fingerprint script again before writing the result. If the digest changed, discard conclusions affected by the drift and repeat the review against the new scope.

## Produce the fix document

Create `.agents/reviews/YYYYMMDD-HHMMSS-working-tree-review.md` using [the report template](assets/review-report-template.md). This ignored report is the only repository write allowed. Populate it with the exact base commit and fingerprint, reviewer count, confirmed findings in priority order, evidence, required correction boundaries, acceptance criteria, verification, reviewed areas, and limitations.

Create the report even when there are no confirmed findings or the review is incomplete. Never invent findings to fill the document. Finish by returning the exact report path, finding counts by priority, verdict, and any independence or verification limitation. Do not fix the findings in the same run.
