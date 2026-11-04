---
name: promebel-implementation-strategy
description: Assess substantial Promebel cross-layer, API or business-rule changes before editing. Skip isolated fixes, documentation-only work and routine maintenance.
---

# Promebel Implementation Strategy

Inspect status and preserve pre-existing changes. Read only affected guides
selected by the root `AGENTS.md`. Define observable acceptance criteria and
record real unknowns instead of inventing business rules.

Briefly identify affected layers/consumers, compatibility and existing-data
implications, money/date semantics, Russian UI and employee permissions,
unresolved decisions, and the smallest sufficient verification (including
required visual or database evidence). Include templates, storage and deployment
only when affected. Reuse facts while source and scope remain current.

Continue implementation when authorized; do not require separate plan approval.
For database changes, invoke `$promebel-database-change`, explain exact scope
and existing-data effects, and obtain approval before protected edits. UI/API
requests alone do not authorize database changes.
