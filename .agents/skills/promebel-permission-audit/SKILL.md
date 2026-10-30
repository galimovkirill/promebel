---
name: promebel-permission-audit
description: Audit Promebel authentication, authorization, role guards, navigation, or role-dependent actions against the canonical UI and API permission matrix.
---

# Promebel Permission Audit

Use this as a focused security and behavior review when permissions change or when the user explicitly asks for an audit.

1. Read the root `AGENTS.md`, `docs/roles.md`, and only the affected feature guide.
2. Inspect both enforcement layers: backend session/role guards and service/controller behavior, plus frontend routing, navigation, action visibility and mutation availability. Hidden UI is not authorization.
3. Check all five roles: `admin`, `designer`, `technologist`, `senior_technologist`, and `claims_manager`. Include anonymous and expired-session behavior when relevant.
4. Verify list, create, edit, delete, payment/document, settings, showroom and user-management operations only when they intersect the change. Check that Russian forbidden/error states do not expose raw English errors.
5. Inspect backend and browser coverage for allowed and denied paths. Prefer targeted regression cases over duplicating the entire matrix in every feature test.

For review-only requests, do not edit files. Report findings in severity order with file/line evidence, the affected role and operation, and the missing enforcement or test. If no defect is found, state the inspected surfaces and residual risk. When the user requested implementation, fix confirmed issues and use the appropriate verification skill.
