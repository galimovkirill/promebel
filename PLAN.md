# Furniture factory CRM implementation plan

## Confirmed first iteration

All current and future user-facing interface text must be in Russian, with Russian UI-library localization and `ru-RU` date/number formatting. This project rule is recorded in `AGENTS.md`.

The first iteration implements email/password sign-in, PostgreSQL-backed sessions, and exactly two roles: `admin` and `designer`. There is no self-registration. Admins have a guarded users table and creation form for either supported role; new accounts can sign in immediately. Designers see a blank workspace with a header and sign-out action. The initial admin is created through a local bootstrap command. More roles, including technologist and senior technologist, will be added through explicit migrations and permission rules.

The broader CRUD roadmap below describes later iterations. Its initial role and ID suggestions are superseded by the confirmed requirements and the schema in `docs/database/schema.sql`.

The implemented Docker stack now builds both applications, runs PostgreSQL on an internal network, and applies migrations before the API starts. See `docs/docker/README.md` for startup, secrets and deployment operations. `compose.dev.yaml` preserves the PostgreSQL-only workflow for host development.

## Implemented orders iteration

The orders list and creation/editing modal are implemented at `/orders`, with access for all authenticated employees. Only admins may delete orders, after confirmation; the API enforces this permission. A version counter prevents concurrent editors from overwriting each other. The `technologist` role is now supported; only admins manage users. The six approved statuses supersede the provisional lifecycle below. Product, delivery and assembly prices are decimal fields; the table shows the computed sum of delivery and assembly as services cost. Contract numbers are unique and include /Р for installments; installation has both date and time. The former stored services price column is removed after backup, and customer links are preserved. The user-approved deletion of orders takes precedence over the provisional draft-only deletion proposal below. See [docs/orders.md](docs/orders.md) for the current scope and Russian interface rules.

## Recommendation

Build a TypeScript monorepo with exactly two application workspaces:

| Area                     | Choice                                                      | Purpose                                                                             |
| ------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Frontend                 | React + Vite                                                | Internal browser application                                                        |
| CRUD framework           | Refine                                                      | Resource pages, data fetching, mutations, authentication and permission integration |
| UI library               | Ant Design + `@refinedev/antd`                              | Tables, forms, drawers, date pickers, notifications and navigation                  |
| Routing and server state | React Router; TanStack Query through Refine                 | Navigation, caching and mutation invalidation                                       |
| Backend                  | NestJS with its default Express adapter                     | Modular REST API with validation and authorization                                  |
| Database and ORM         | PostgreSQL + Prisma                                         | Relational data, typed queries and versioned migrations                             |
| Monorepo                 | pnpm workspaces                                             | One install and lockfile, separate frontend/backend dependencies                    |
| API contract             | NestJS OpenAPI + openapi-typescript                         | Generate frontend API types from backend DTOs                                       |
| Infrastructure           | Docker Compose for both apps and PostgreSQL                 | Reproducible full stack; separate database-only development setup                   |
| Quality tools            | ESLint, Prettier, TypeScript; focused API and browser tests | Consistency and verification of important workflows                                 |

Refine + Ant Design is my recommended development accelerator for this project. Refine targets CRUD applications and its Ant Design integration supplies table and form hooks. The expected time saving is an architectural judgment, not a measured benchmark. See the [Refine overview](https://refine.dev/core/docs/) and [Ant Design integration](https://refine.dev/core/docs/ui-integrations/ant-design/introduction/).

NestJS adds some structure compared with a minimal Express service, but modules, guards, DTOs and its resource generator provide a repeatable pattern for each feature. The generator creates scaffolding; persistence and business rules still need implementation. See the [NestJS CRUD generator](https://docs.nestjs.com/recipes/crud-generator).

Prisma fits this application's straightforward relational CRUD needs and has a documented NestJS integration. Use standard PostgreSQL; a hosted Prisma database is optional. See the [NestJS Prisma guide](https://docs.nestjs.com/recipes/prisma).

React-admin + Material UI is a credible alternative if the team already knows that ecosystem. I prefer Refine here for its Ant Design integration and the planned custom order form. See the [React-admin tutorial](https://marmelab.com/react-admin/Tutorial.html).

## Working assumptions and scope

The MVP serves one factory, primarily through desktop browsers, with authenticated internal users and one business currency. The core workflow is customer management, furniture catalog maintenance and customer order tracking. Exact fields, permission boundaries and order statuses need a brief domain review before schema implementation.

Prioritize these resources:

| Resource     | MVP functionality                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Customers    | Company/person details, contact information, address, notes, archive                                |
| Contacts     | Multiple contacts per customer, primary contact selection                                           |
| Products     | SKU, name, category, material/finish description, standard dimensions, base price, archive          |
| Orders       | Customer, assigned designer/technologist, dates, delivery address, line items, total, status, notes |
| Users        | Admin-managed accounts, active flag and role                                                        |
| Audit events | Actor, action, affected record, timestamp and selected changed fields                               |

Start with the confirmed `admin` and `designer` roles. Admins manage accounts; designer workflows will be defined later. Audit access is admin-only when that feature is introduced. Refine can hide unavailable actions, while NestJS must independently enforce every permission.

Potential follow-up modules are suppliers, raw materials, inventory movements, tasks, attachments and CSV import/export. Treat inventory accounting, bills of materials, production scheduling, payroll, invoicing and external accounting integrations as separately scoped work. Tracking an order's production status does not require implementing a production planning system.

## Repository structure

```text
promebel/
  apps/
    frontend/
      src/
        app/                 # Refine setup, router and layout
        api/                 # HTTP client, data provider, generated API types
        auth/                # Authentication and UI permission providers
        features/
          customers/
          contacts/
          products/
          orders/
          users/
        components/          # Small reusable presentation components
      package.json
    backend/
      src/
        common/              # Validation, error mapping and permission guards
        prisma/              # Prisma service
        modules/
          auth/
          users/
          customers/
          contacts/
          products/
          orders/
          audit/
        main.ts
      prisma/
        schema.prisma
        migrations/
        seed.ts
      test/
      package.json
  docs/
    api/openapi.json         # Generated API contract
  compose.yaml
  compose.dev.yaml
  pnpm-workspace.yaml
  package.json               # Shared development and verification commands
  pnpm-lock.yaml
  tsconfig.base.json
  .env.example
  README.md
```

Use pnpm's root workspace to manage both applications; keep NestJS as a single application inside `apps/backend`. pnpm supports workspace packages and a shared lockfile. See [pnpm workspaces](https://pnpm.io/workspaces).

Keep Prisma and database models inside the backend. Generate frontend request/response types from OpenAPI rather than importing backend internals. Root configuration files are sufficient for shared tooling initially. Add shared packages only when there is an actual reusable module; add task caching if build times justify it.

## Architecture and API contract

```mermaid
flowchart LR
  UI[React + Refine + Ant Design] --> DP[Refine data provider]
  DP -->|REST JSON /api/v1| API[NestJS controllers and guards]
  API --> S[Feature services]
  S --> ORM[Prisma]
  ORM --> DB[(PostgreSQL)]
```

Use a single backend deployment with feature modules. Controllers handle HTTP and DTO validation; services implement permissions dependent on records, business rules, transactions and Prisma queries. Begin with direct Prisma calls in services rather than adding a generic repository layer.

Each ordinary resource gets list, detail, create, update and archive/delete routes. For example:

```text
GET    /api/v1/customers?page=1&pageSize=25&search=oak&sort=name&order=asc
GET    /api/v1/customers/:id
POST   /api/v1/customers
PATCH  /api/v1/customers/:id
DELETE /api/v1/customers/:id
PATCH  /api/v1/orders/:id/status
```

Define one list response: `{ data: [...], total: 123, page: 1, pageSize: 25 }`. Detail and mutation responses return explicitly defined DTOs. A successful deletion/archive returns HTTP 204. Define supported filters per resource, including customer, designer/technologist, order status and date range for orders. Support an IDs filter for Refine's related-record lookups.

Implement one custom Refine data provider that maps pagination, filters, sorting, related-record queries, response envelopes and errors to this contract. Specify this mapping while building the first resource. Refine's data hooks already use TanStack Query; use that integration for server state. See the [Refine data provider guide](https://refine.dev/core/docs/data/data-provider/).

Backend validation rejects unexpected fields and invalid types. Allowlist sortable/filterable fields, cap page size and return a stable error object such as `{ code, message, fieldErrors }`. Map missing records to 404 and uniqueness/version conflicts to 409. Show field validation errors next to the relevant frontend inputs.

Use NestJS DTOs to produce an OpenAPI document, then generate frontend types with openapi-typescript. Generation should run without requiring a live production database. CI verifies generated files match the API contract. Generated TypeScript types do not replace runtime validation. See [NestJS OpenAPI](https://docs.nestjs.com/openapi/introduction) and [openapi-typescript](https://openapi-ts.dev/introduction).

## Data model and business rules

Relationships: a customer has many contacts and orders; an order belongs to a customer and an assigned user; an order has many line items; each line item references a product.

Preserve the reviewed schema's generated BIGINT user IDs and application-supplied string order/customer IDs. User emails are unique and normalized. Product identifiers, SKU uniqueness, archive timestamps and order versioning will be defined when those features are implemented. Index foreign keys and frequently used order filters; measure actual query behavior before adding specialized search infrastructure.

Orders contain line-item snapshots of product name, SKU, agreed dimensions/finish and unit price. Later catalog changes must not alter existing orders. Store dimensions in one documented unit, such as millimeters. Validate positive dimensions and quantities, and nonnegative prices. Model products and order items with explicit fields before considering flexible JSON attributes.

Store monetary values as PostgreSQL decimal values and serialize them as decimal strings. Calculate totals with decimal arithmetic on the backend. The MVP total is the sum of quantity times agreed unit price; taxes, discounts and payment accounting require an explicit scope decision. Store currency on orders even when the UI initially uses only one currency.

Create or update an order and its items in a transaction. Include a client-supplied version in updates so concurrent edits return a conflict instead of silently overwriting another user's work. Write audit events in the same transaction as the mutation.

Proposed lifecycle: draft → confirmed → in production → ready → delivered, with cancellation from agreed intermediate states. Define allowed transitions on the backend. Restrict line-item editing after confirmation unless a separately authorized change workflow is introduced. These statuses are proposals to validate with factory staff.

Archive referenced customers/products and keep them readable through existing orders. Hard-delete only eligible draft orders; retain confirmed orders and use cancellation. Foreign-key restrictions prevent accidental loss of referenced data. Keep audit records free of passwords and session secrets.

## User interface

Use an Ant Design layout with sidebar navigation, breadcrumbs, a user menu and consistent list/detail/create/edit screens. Most lists use server pagination, filtering and sorting; persist filters in the URL. Provide clear loading, empty, permission-denied and error states, plus confirmation before destructive actions.

Build customers first as the reference implementation, then reuse its patterns for contacts and products. Use Refine's Ant Design table/form hooks and Ant Design Form validation. Create a dedicated order form with customer/product selectors and editable line items; show an estimated total while treating the server result as authoritative. Put status changes and order history on the detail page. Start the home screen with simple counts and overdue orders rather than elaborate charts.

## Authentication and operation

For the default single-origin deployment, use backend sessions with opaque IDs in Secure, HttpOnly, SameSite cookies and a PostgreSQL session store. Include CSRF protection on mutations, hashed passwords, login rate limiting, expiration, logout invalidation and account-disable handling. Public self-registration is unnecessary for internal accounts. If an existing identity provider is available, evaluate using it during the domain review. NestJS supports session middleware, but its default in-memory store is unsuitable for production. See [NestJS sessions](https://docs.nestjs.com/techniques/session).

During development, proxy `/api` from Vite to NestJS. In production, serve frontend assets and route `/api` to the backend through the same HTTPS origin. Deploy the backend as a Node container and use a managed PostgreSQL service or an existing maintained database. Keep database credentials and session secrets exclusively on the server.

Use Docker Compose for a persistent local PostgreSQL instance and example environment files. Pin compatible stable tool versions and a supported Node.js LTS version when scaffolding; commit the lockfile. Run reviewed Prisma migrations as a deployment step. Enable structured logs, health checks, automated database backups and a verified restore procedure.

## Implementation sequence

The estimates below assume one experienced full-stack developer, timely domain feedback and the MVP scope above. They are planning ranges, not delivery commitments.

| Phase                                      | Deliverable and completion check                                                                                                                        | Estimate |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1. Confirm scope and foundation            | Review fields/roles/statuses; workspace, local database, app skeletons, environment validation and CI work from a clean checkout                        | 1–2 days |
| 2. Authentication and first vertical slice | Login/logout and roles; customer list/detail/create/edit/archive work through UI, API and PostgreSQL; contract generation and provider mapping verified | 3–5 days |
| 3. Remaining simple resources              | Contacts, products and admin user management follow the established pattern; archive and relationship rules work                                        | 2–4 days |
| 4. Orders                                  | Line items, price snapshots, totals, lifecycle, concurrent-edit protection and audit history work end to end                                            | 4–6 days |
| 5. Release preparation                     | Workflow tests, staging deployment, staff review, backup restore, documentation and agreed fixes complete                                               | 3–5 days |

Initial estimate: 13–22 developer days, excluding larger imports, integrations and later modules. The first customer workflow should be usable before the rest of the system is built.

## Verification and acceptance criteria

CI should run dependency installation from the lockfile, linting, type checks, contract-generation checks, builds and focused tests. This iteration uses Node's built-in test runner with Supertest and disposable PostgreSQL for backend integration tests, and Playwright for the principal browser workflows. Add frontend unit tests when custom calculations or interaction logic warrant them.

Verify customer CRUD and archive behavior, product uniqueness, foreign-key protection, unauthorized API mutations, session invalidation, order transaction rollback, price snapshot preservation, decimal totals, invalid status transitions and concurrent-edit conflicts. Browser coverage should include login, customer creation, product selection, order creation and a permitted status change.

The first iteration is ready when an admin can create accounts in both supported roles, those accounts can sign in, designers see the blank layout and cannot manage users, and logout invalidates the session. Later business-MVP criteria include finding customers, creating orders with furniture items, tracking them to completion, history, and backup restoration; permissions for those workflows will be agreed before implementation.

Before phase 1 ends, resolve whether customers are companies, individuals or both; whether furniture is standard, custom or mixed; required order fields and permissions; currency/tax rules; interface language; deployment location; and any mandatory existing-data import. The proposed architecture can proceed while these business decisions are collected.
