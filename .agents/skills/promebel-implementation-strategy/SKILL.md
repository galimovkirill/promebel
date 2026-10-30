---
name: promebel-implementation-strategy
description: Assess a substantial Promebel feature, API, or business-rule change before editing by mapping affected layers, compatibility, approval gates, and verification. Do not use for small isolated fixes or documentation-only work.
---

# Promebel Implementation Strategy

Produce a right-sized implementation strategy, then continue with the requested work unless a real approval boundary or missing product decision requires a pause.

1. Inspect the working tree and preserve unrelated or pre-existing changes.
2. Read only the guides selected by the root `AGENTS.md` for the affected scope.
3. Convert the request into observable acceptance criteria. Record genuine unknowns instead of inventing business rules.
4. Map the affected surfaces: frontend, API, persistence, permissions, generated OpenAPI/types, shared fixtures, tests, documentation, contract templates, storage, and deployment behavior. Include only surfaces that actually apply.
5. Identify compatibility requirements for existing data, API consumers, Russian UI text, money/date semantics, and all five employee roles.
6. State the smallest sufficient verification scope, including whether desktop/mobile visual review or database-backed checks are required.

If the change requires any database modification, explain the exact proposed change and its effect on existing data, invoke `$promebel-database-change`, and stop before database-related edits until the user explicitly approves them. An interface or API request alone is not approval.

Keep the strategy concise: intended behavior, affected areas, key risks or decisions, approval gates, and verification. Do not require a separate plan approval when the user already requested implementation and no protected decision remains.
