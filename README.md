# Promebel CRM

TypeScript monorepo with two applications: React/Vite/Refine/Ant Design in `apps/frontend`, and NestJS/Prisma/PostgreSQL in `apps/backend`.

The interface language is Russian, including library controls, validation, notifications and displayed dates/numbers (`ru-RU`). This is a mandatory rule for all future UI work; see [AGENTS.md](AGENTS.md). Code identifiers and API role values stay in English.

## Implemented features

- Sign in with email and password; no registration page or registration API.
- Supported roles: `admin`, `designer`, `technologist`, `senior_technologist` and `claims_manager` (Администратор, Дизайнер, Технолог, Старший технолог, Менеджер по рекламациям). See [roles and permissions](docs/roles.md).
- Admins have a guarded users table with server pagination and a creation form. They can create any supported role, including another admin.
- New users can sign in immediately with the email and password entered by the admin.
- All authenticated employees can open `/orders` from «Заказы», browse the paginated table and edit orders in a modal. Only admins and designers can create orders; only admins can delete them, with confirmation. The «Заказчик» section offers searchable customer selection and customer creation without losing the order draft. The table combines delivery and assembly prices into «Стоимость услуг». See [the orders specification](docs/orders.md).
- All non-admin roles use the workspace landing page with the shared navigation and sign-out action.
- Both the page and backend user-management routes enforce admin access.

Passwords are bcrypt hashes (cost 12); hashes never appear in API responses. Email addresses are trimmed, lowercased and unique. Passwords require at least eight characters and at most 72 UTF-8 bytes. Sessions are stored in PostgreSQL, expire after eight hours of inactivity, rotate on login and are invalidated on logout. Mutations require a session-bound CSRF token. Login attempts are limited to five per IP address per minute in this single-server iteration.

## Run with Docker

Prerequisites: Docker Engine/Desktop with Compose v2. No host Node.js, pnpm or PostgreSQL installation is needed to run the app.

Obtain explicit user approval before database setup or full-stack startup. The acknowledgement flag below confirms prior approval.

```sh
node scripts/setup-docker.mjs --allow-database-changes
docker compose --env-file .docker/compose.env up --build -d --wait
docker compose --env-file .docker/compose.env run --rm admin
```

The first command needs Node.js once to generate private configuration and random secrets. If Node.js is unavailable, use the container-based setup command in the [Docker guide](docs/docker/README.md). With pnpm installed, the equivalent commands are `pnpm docker:setup --allow-database-changes`, `pnpm docker:up --allow-database-changes` and `pnpm docker:admin --allow-database-changes`.

Open **http://localhost:8080** and sign in with the initial admin credentials you entered. The frontend serves the production React build and proxies `/api` to the backend. Only the frontend port is published, on loopback by default. PostgreSQL data and login sessions survive container recreation. Migrations run automatically before the API starts.

See the [Docker guide](docs/docker/README.md) for architecture, configuration, development, backups, upgrades and HTTPS deployment. Stop with `pnpm docker:down --allow-database-changes` or `docker compose --env-file .docker/compose.env down`; data is retained.

For routine server updates, the root `Makefile` provides short commands:

```sh
make update   # Git pull, rebuild and recreate backend/frontend only
make status
make logs
make backup
```

`make update` uses `--no-deps`, so it does not start PostgreSQL or run
migrations. For a reviewed release with approved migrations, back up first and
run `make update-migrations DATABASE_CHANGES_APPROVED=yes`. Run `make help` for
the complete list.

## Develop entirely in Docker

On an already initialized local Docker stack with PostgreSQL running:

```sh
pnpm docker:dev
```

Open **http://localhost:8080**. Frontend runs Vite hot reload and backend runs Nest
watch; saving source files updates the running applications. This uses the
existing database and starts only the app containers, without database setup or
migrations. Return to compiled production images with `pnpm docker:prod`.
See [the Docker development guide](docs/docker/README.md#development-and-verification)
for mounted paths, rebuilding dependencies and commands without host pnpm.

## Run locally for development

Prerequisites: Node.js 24+, pnpm 12.9.1 and PostgreSQL 17+ (or Docker Compose).

```sh
pnpm install
pnpm env:setup --allow-database-changes
docker compose -f compose.dev.yaml up -d --wait
pnpm db:generate
pnpm db:deploy --allow-database-changes
pnpm admin:create --allow-database-changes
pnpm dev
```

`env:setup` creates a private, gitignored `.env` file with a random session secret and the development Compose database settings. It never overwrites an existing file. The separate `compose.dev.yaml` runs only PostgreSQL while the apps run locally with hot reload. For an existing PostgreSQL server, adjust `DATABASE_URL` in `.env` and skip the Docker step. If port 5432 is already occupied, change the development Compose port mapping and connection URL accordingly.

`admin:create` asks for the initial admin's email, name and password; password entry is hidden. It refuses to run if an admin already exists. Additional users are created through the admin page. For noninteractive bootstrap, provide `ADMIN_EMAIL`, `ADMIN_NAME` and `ADMIN_PASSWORD` through the process environment or a secret manager; there are no built-in account credentials.

Open **http://localhost:5173** and sign in. The backend listens on `127.0.0.1:3000`; Vite proxies `/api` requests. Development API documentation is at **http://localhost:3000/api/docs**.

## Database

The source model is [schema.prisma](apps/backend/prisma/schema.prisma). The committed initial migration includes the reviewed `customers` and `orders` tables plus authentication fields on `users` and a session table. Later migrations add the current order fields, employee roles, factory settings and optimistic version checks. Migration `202610110002_database_hardening` converts customer/order identifiers to native UUIDs, requires contract/product values, enforces installment calculations, adds customer concurrency metadata and creates indexes for pagination and trigram customer search.

[schema.sql](docs/database/schema.sql) is the initial baseline creation document; the orders migration upgrades it to the current model. Use Prisma migrations for the application; the [database guide](docs/database/README.md) explains the standalone alternative and its assumptions. Never apply both the SQL creation document and the initial migration to the same database without recording the appropriate migration baseline.

After explicit approval of the database changes, edit the Prisma model and create a named migration with `pnpm --filter @promebel/backend exec prisma migrate dev --name <description>`. Named SQL check constraints must be updated explicitly when their permitted values change. Review migrations before applying them to production. `pnpm db:deploy --allow-database-changes` applies committed migrations.

## API and role boundaries

| Endpoint                               | Access                                                               |
| -------------------------------------- | -------------------------------------------------------------------- |
| `GET /api/v1/health`                   | Public readiness check; returns 503 when the database is unavailable |
| `GET /api/v1/auth/csrf`                | Anonymous or authenticated; obtains the request token                |
| `POST /api/v1/auth/login`              | Email/password + request token                                       |
| `GET /api/v1/auth/me`                  | Authenticated user; returns public profile                           |
| `POST /api/v1/auth/logout`             | Request token; destroys the session                                  |
| `GET /api/v1/users?page=1&pageSize=25` | Admin only; page size 1–100                                          |
| `POST /api/v1/users`                   | Admin only + request token; `name`, `email`, `password`, `role`      |

| `GET /api/v1/orders?page=1&pageSize=25` | All authenticated roles; page size 1–100 |
| `POST /api/v1/orders` | Admin and designer only + request token |
| `GET /api/v1/orders/:id` | All authenticated roles |
| `PATCH /api/v1/orders/:id` | All authenticated roles + request token; requires current version |
| `DELETE /api/v1/orders/:id` | Admin only + request token; returns 204 |

Unauthenticated protected requests return 401, unauthorized roles return 403, duplicate emails return 409, and invalid inputs return 400. Lists return `{ data, total, page, pageSize }`. Password fields are accepted only as inputs.

To add further roles, first obtain explicit approval for the database change, then update `SUPPORTED_ROLES` in the backend, add a migration replacing `users_role_check`, define route permissions and landing pages, regenerate API types, and extend the frontend's `ROLE_LABELS`. New roles must receive explicit access rules; the users endpoints remain admin-only.

## Verification

Use the [scoped verification and deployment workflow](docs/workflow.md). Implementation progress is tracked in the [workflow optimization checklist](docs/workflow-optimization.md).

For UI-only work, run `pnpm verify:ui`, inspect the screenshots, then use `pnpm deploy:ui` to build and update only the frontend. UI checks use in-memory API fixtures and require no database or backend. API/database verification and maintenance commands require explicit user approval before execution; acknowledge prior approval with `--allow-database-changes`. The flag itself does not grant permission.

```sh
pnpm api:generate
pnpm typecheck
pnpm lint
pnpm build
pnpm format:check
```

`api:generate` exports OpenAPI from the backend and generates frontend API types. It does not need a running database. Regenerate and commit both artifacts after changing DTOs or endpoints.

For the full database/API/browser suite, install local PostgreSQL command-line tools and the Playwright browser, then run:

```sh
pnpm exec playwright install chromium
pnpm verify:local --allow-database-changes
```

After explicit approval, the full verifier creates temporary PostgreSQL databases, applies both the standalone document and Prisma migration separately, builds each application once and runs API tests, bootstraps an admin, and exercises both roles in a fresh browser profile. It removes the temporary database cluster when finished. Use `pnpm verify:api --allow-database-changes` for backend/API checks or `pnpm verify:db --allow-database-changes` for migration/data-preservation checks. Set `PG_BIN` if PostgreSQL tools are outside `PATH`; the macOS PostgreSQL 17 installer directory is also detected. Python 3 is required only for this verification helper.

On macOS with installed Google Chrome, the verifier automatically uses Chrome. To select an installed Chrome explicitly, use `PLAYWRIGHT_CHANNEL=chrome pnpm verify:local --allow-database-changes`; a bundled Chromium download is then unnecessary. `python3 scripts/verify-local.py --api-only --allow-database-changes` skips browser checks.

The API and browser suites cover historical order migration, all six statuses, order persistence, role-specific assignments, unique contract numbers, installment suffixes, date/time and grouped price input, exact decimal validation, Russian labels and error states, as well as credentials, sessions, role restrictions, user creation, duplicate email, validation, request tokens, rate limiting and password exclusion. Browser coverage checks admin creation of both roles, immediate login, designer layout, protected navigation, session persistence on reload and logout. To run API tests independently, supply `TEST_DATABASE_URL` pointing to an already-migrated dedicated database whose name ends in `_test`.

`pnpm verify:docker --allow-database-changes` builds and exercises the complete Docker stack in an isolated Compose project. It verifies health, proxying, static assets, non-root execution, database permissions, persistent sessions after container recreation, and the same browser workflows against the production frontend. Its temporary database volume and secrets are removed afterward. Use `node scripts/verify-docker.mjs --api-only --allow-database-changes` to skip browser checks.

## Production configuration

The Docker stack uses production builds. For a public deployment, follow the [HTTPS configuration](docs/docker/README.md#https-deployment); TLS termination and backups must be configured for your server.

For a deployment outside Docker, build with `pnpm build`, apply migrations with `pnpm db:deploy --allow-database-changes`, and run `pnpm --filter @promebel/backend start`. Serve the frontend's `dist` directory and proxy `/api` to the backend on the same HTTPS origin with SPA fallback to `index.html`. Set `NODE_ENV=production`, `APP_ORIGIN` to the exact HTTPS origin and `SESSION_SECRET` to a private random secret. Set `HOST=0.0.0.0` if listening inside a container. `DATABASE_URL_FILE` and `SESSION_SECRET_FILE` accept mounted secret files instead of the corresponding environment values. Set `TRUST_PROXY` to the exact trusted proxy count only when the backend is behind that proxy. Public production origins require HTTPS and Secure cookies by default. An isolated trusted network may explicitly opt in to unencrypted HTTP with `COOKIE_SECURE=false` and `ALLOW_INSECURE_HTTP=true`; credentials, sessions and business data then travel without transport encryption.

Creation and listing of users, customer lookup and creation, plus creation, listing, editing and admin-only deletion of orders are implemented. Account editing, deactivation, password reset, email delivery and other business resources will be scoped separately.
