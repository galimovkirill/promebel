---
name: promebel-api-contract-sync
description: Propagate a Promebel HTTP endpoint, DTO, response-shape, or API error-contract change through backend code, OpenAPI, generated frontend types, clients, fixtures, tests, and documentation.
---

# Promebel API Contract Sync

Keep the backend contract, generated artifacts and every consumer synchronized.

1. Read the affected feature guide and inspect the controller, DTO, presenter/service, frontend client/types, in-memory fixtures, backend tests, UI tests and feature documentation that consume the contract.
2. Decide compatibility explicitly: required versus optional fields, omitted versus `null`, decimal/date serialization, pagination, optimistic versioning, errors, permissions, and stable identifiers.
3. Implement the backend source contract first. An API request does not authorize a database change; invoke `$promebel-database-change` and wait for approval if persistence must change.
4. Run `pnpm api:generate` after source edits. Treat `docs/api/openapi.json` and `apps/frontend/src/api/schema.d.ts` as generated artifacts: inspect and commit their diffs, but do not use manual edits as the source of truth.
5. Update frontend request/response adapters, query invalidation, Russian error presentation, shared fixtures, and relevant backend/UI tests. Ensure fixtures reject unexpected calls rather than silently masking an unsynchronized client.
6. Run the smallest sufficient non-database verification. Database-dependent API checks remain separately approval-gated.

Report the compatibility decision, regenerated artifacts, consumers updated, checks run, and any database-backed behavior not verified.
