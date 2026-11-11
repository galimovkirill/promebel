# Docker operations

## Start the CRM

Database setup, full-stack operations and real-database verification require explicit user approval under [AGENTS.md](../../AGENTS.md). Run the corresponding Make target only after approval. For UI-only changes, use `make verify` and `make deploy SCOPE=ui`; see [the deployment workflow](../workflow/deployment.md).

The root `compose.yaml` builds and runs the complete application. Install Docker with Compose v2, then generate configuration once:

```sh
make docker ACTION=setup
```

Without host Node.js, run the same helper in a temporary container from the repository root:

```sh
make docker ACTION=setup-container
```

After approval, start and create the initial admin interactively:

```sh
make docker ACTION=up
make db ACTION=admin MODE=docker
```

Open **http://localhost:8080**. Password entry is hidden. The bootstrap command refuses to create another admin if one already exists; subsequent users are created through the admin page. No default application accounts are shipped. The optional `admin` service runs only when explicitly invoked.

Use `make docker ACTION=setup`, `make docker ACTION=up`, `make db ACTION=admin MODE=docker` and `make docker ACTION=down`. A plain `docker compose` invocation does not load `.docker/compose.env`; always provide `--env-file`.

## Reset a test stand with demo data

The two guarded commands preserve schema and Prisma migration history:

- `make db ACTION=reset` deletes every application record, including users,
  sessions and factory settings, and restarts identity counters. It creates no
  replacement records. Existing browser sessions are invalidated. Its dedicated
  maintenance container uses the existing owner connection, required for
  `TRUNCATE ... RESTART IDENTITY`, and does not start dependencies or migrations.
  PostgreSQL must already be running.
- `make db ACTION=seed` fills an empty database with a new administrator,
  designers, showrooms, customers, orders, contracts, installments, payments and
  blacklist examples. It refuses if any application table contains data.
  It uses the restricted application connection; the backend receives no owner
  credentials or additional database privileges.

Each command runs in its own transaction. Neither changes physical files under
`storage/`. Stop application traffic while resetting a stand. Back up any data
you need before resetting:

```sh
make db ACTION=backup
make db ACTION=reset
make db ACTION=seed
```

Reset interactively requires the exact confirmation `УДАЛИТЬ ВСЕ ДАННЫЕ`.
For non-interactive use, supply `DATABASE_RESET_CONFIRM` to that process.
Seed asks for the administrator email and a shared demo password; alternatively
supply `DEMO_ADMIN_EMAIL` and `DEMO_PASSWORD` to that process. Do not save
passwords in `.docker/compose.env` or shell history.

For a clean real installation, skip seed and create an administrator with
`make db ACTION=admin MODE=docker`, then configure the factory and showrooms.
Reset and seed default to Docker; add `MODE=local` to use the local backend
connection. In local mode use `make db ACTION=admin` to create the administrator.

The reset and mock-data scripts must be updated together with future schema migrations and
database-backed business-rule changes. See the mandatory
[maintenance contract](../database/README.md#demo-reset-maintenance-contract)
and [verification workflow](../workflow/database.md#demo-reset-maintenance-and-verification).

## Services and safeguards

| Service    | Purpose                                                                | Network / identity                                                  |
| ---------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `frontend` | Production Vite assets, SPA fallback and `/api` reverse proxy on Nginx | Only published port, localhost:8080; UID 101                        |
| `backend`  | Compiled NestJS API and PostgreSQL-backed sessions                     | Internal port 3000; UID 1000                                        |
| `postgres` | PostgreSQL 17, persisted in `crm_postgres_data`                        | Internal database network; no published port                        |
| `migrate`  | Applies committed Prisma migrations, then exits                        | Separate tooling image and database owner credentials; UID 1000     |
| `admin`    | One-time initial admin bootstrap                                       | Same production runtime image and application credentials; UID 1000 |

Migrations wait for PostgreSQL readiness. The API waits for successful migration completion and the frontend waits for API readiness. `/api/v1/health` checks the database without exposing credentials; `/healthz` checks Nginx. Production Swagger is disabled. Startup failures are visible through `docker compose --env-file .docker/compose.env logs` and `ps -a`.

Nginx compresses text assets, caches versioned assets and re-resolves the backend through Docker DNS so an API container replacement does not leave a stale upstream address. The PostgreSQL initialization script is packaged in its image, avoiding host bind-mount permission differences during startup.

Both applications use multi-stage builds, pinned base-image digests, a frozen pnpm lockfile and BuildKit dependency caches. The frontend runtime contains only Nginx and built assets. The API runtime contains compiled code and production dependencies; Prisma CLI, Nest CLI and TypeScript remain in the build/migration image. Host dependencies, build artifacts, environment files and secrets are excluded from the Docker build context.

The application containers run as non-root with all Linux capabilities dropped, no privilege escalation, read-only root filesystems, explicit temporary writable mounts, process limits and an init process. API/frontend memory limits are 512/64 MiB. Container logs rotate, and long-running services restart unless stopped. PostgreSQL keeps its writable data volume and starts with the standard image entrypoint so it can initialize volume ownership before dropping to its PostgreSQL user. Generated contract PDFs are bind-mounted from `storage/contracts`, and employee-uploaded order files are bind-mounted from `storage/order-attachments`. Uploaded contract templates are bind-mounted from `storage/contract-templates`. All three directories remain available after backend-container replacement and are intentionally gitignored.

The PostgreSQL network is internal. `promebel_owner` owns the schema and applies migrations; `promebel_app` has table CRUD and sequence privileges, but cannot create schema objects or access migration history. Both roles are non-superusers and cannot create databases or roles. The PostgreSQL superuser credential is mounted only into PostgreSQL. Default grants cover tables created by future owner migrations.

## Configuration and secrets

`.docker/compose.env` contains deployment settings. `.docker/secrets/` contains six generated secret files: PostgreSQL bootstrap/owner/application passwords, the two matching database connection URLs, and the session-signing secret. They are gitignored and excluded from builds. The Docker setup does not read the host-development `.env`.

The setup helper never overwrites existing credentials. If configuration is partially missing, it stops and asks you to restore the files. Keep a protected copy of the configuration together with your database backups. The parent directories use mode `0700`; secret files use `0444` because local Compose bind-mounts source permissions and the non-root processes must read them. Compose file secrets are host files, not an encrypted secret-management service; restrict host access and use a managed secret store for deployments that need one.

| Setting               | Default                 | Meaning                                                           |
| --------------------- | ----------------------- | ----------------------------------------------------------------- |
| `WEB_PORT`            | `8080`                  | Published frontend port                                           |
| `BIND_ADDRESS`        | `127.0.0.1`             | Host interface; keep loopback when using a host TLS proxy         |
| `APP_ORIGIN`          | `http://localhost:8080` | Exact browser origin, including port; used for request validation |
| `PUBLIC_SCHEME`       | `http`                  | Scheme Nginx sends to the API in `X-Forwarded-Proto`              |
| `COOKIE_SECURE`       | `false`                 | Explicit local HTTP exception; use `true` with HTTPS              |
| `ALLOW_INSECURE_HTTP` | `false`                 | Explicit opt-in to non-loopback HTTP; sends credentials in clear  |
| `TRUST_PROXY`         | `1`                     | Number of trusted proxies before the API                          |
| `DOCKER_SECRETS_DIR`  | `./.docker/secrets`     | Optional alternative directory containing the six files           |

Changing `WEB_PORT` requires changing `APP_ORIGIN` as well. For example, use `WEB_PORT=8085` with `APP_ORIGIN=http://localhost:8085`. The URL you open in the browser must match `APP_ORIGIN`; `localhost` and `127.0.0.1` are different origins.

### Direct HTTP deployment by IP

Direct HTTP is available only as an explicit opt-in for an isolated, trusted
network. It sends passwords, session cookies and business data without transport
encryption. For `http://128.56.233.12:8000`, set:

```dotenv
BIND_ADDRESS=0.0.0.0
WEB_PORT=8000
APP_ORIGIN=http://128.56.233.12:8000
PUBLIC_SCHEME=http
COOKIE_SECURE=false
ALLOW_INSECURE_HTTP=true
TRUST_PROXY=1
```

Replace the example address with the server's actual IP and allow TCP port 8000
in both the host and provider firewalls. Do not publish the backend or PostgreSQL
ports. Recreate the application containers after changing these values. Prefer
the HTTPS deployment below for any untrusted network, including the Internet.

Database role creation runs only when the PostgreSQL volume is empty. Editing password files after initialization does not update database passwords. Rotate credentials through a controlled database operation, update both password files and connection URLs consistently, then recreate affected containers. Changing the session secret invalidates existing logins.

## HTTPS deployment

Place a TLS reverse proxy in front of the frontend. Provision your domain and certificate, then update `.docker/compose.env`, for example:

```dotenv
BIND_ADDRESS=127.0.0.1
WEB_PORT=8080
APP_ORIGIN=https://crm.example.com
PUBLIC_SCHEME=https
COOKIE_SECURE=true
ALLOW_INSECURE_HTTP=false
TRUST_PROXY=2
```

Here the two trusted proxies are the host TLS proxy and the container Nginx. Configure the TLS proxy to replace client-supplied forwarded headers and forward to `http://127.0.0.1:8080`. Do not expose that HTTP port directly to untrusted clients. Set the exact proxy count for your topology; if TLS terminates at container Nginx instead, configure its certificates and use one trusted proxy.

The API requires HTTPS and Secure cookies for public production origins. The loopback-only HTTP exception exists for local Docker use. Compose does not provision certificates, a public domain or an external reverse proxy. Recreate the stack after configuration changes using the normal startup command.

## Stop, upgrade and back up

```sh
docker compose --env-file .docker/compose.env down
docker compose --env-file .docker/compose.env up --build -d --wait
```

`down` removes containers and networks while retaining PostgreSQL data. `down --volumes` deletes the database permanently; reserve it for intentional disposal. This stack uses a different data-volume name from the earlier development-only Compose setup and does not migrate an existing development database automatically. Move existing data through a reviewed dump/restore or migration procedure.

Review and back up the database before deploying new migrations. Use compatible schema changes when running versions overlap. To make a logical backup:

```sh
mkdir -p backups
chmod 700 backups
docker compose --env-file .docker/compose.env exec -T postgres \
  pg_dump -U postgres -d promebel --format=custom --no-owner --no-acl > backups/promebel.dump
chmod 600 backups/promebel.dump
```

Move backups to protected storage outside the Docker host and regularly test restoration. Back up the PostgreSQL data together with all three host directories `storage/contracts`, `storage/order-attachments` and `storage/contract-templates`; database metadata is not sufficient without the corresponding files. Restore into a separate fresh stack that already has roles initialized, using `pg_restore --role=promebel_owner` with an appropriate restore procedure; do not overwrite a live CRM database casually. This Compose setup is for a single host and does not implement database replication or automated backups.

Pinned digests make base images explicit. Refresh Node/Nginx/PostgreSQL digests periodically after reviewing updates and rerunning verification; `docker compose pull` alone cannot advance pinned versions. PostgreSQL major-version upgrades require an explicit database upgrade procedure.

## Development and verification

For development entirely in Docker on the existing local stack:

```sh
make docker ACTION=dev
```

Open **http://localhost:8080** (or the configured `WEB_PORT`). This applies
`compose.watch.yaml` to the existing Compose project: frontend runs Vite with
hot reload, backend runs Nest with `--watch`. Source files are bind-mounted from
`apps/frontend/src` and `apps/backend/src`. Polling handles Docker Desktop file
notifications. Containers use the existing database URL and secrets. PostgreSQL
must already be running and its approved migrations must already be applied.
The command builds/starts only app services with `--no-deps`, so it cannot start
PostgreSQL or migrate. It preserves `compose.dbeaver.yaml` and the database volume.
Prisma client generation writes only inside the backend container, not the host
source or database. Development and production images use separate tags.

Changes inside `src` update without rebuilding. Frontend `index.html` and
`vite.config.ts` are also mounted. After changing dependencies, Dockerfiles or
backend compiler configuration or approved Prisma schema, rerun `make docker ACTION=dev` to rebuild. Dev images install dependencies without requiring a production build; Vite development does not replace TypeScript checks before release. Do not run a
full Compose `up` with the watch override: use the app-only helper. UI checks and
the normal database approval rule still apply to your code changes.

The backend development command uses `nest start --watch --no-shell`. Nest
controls the server process directly, so restarts work in the slim image without
`ps`. Running through a shell can leave the previous server listening on port
3000: the new server fails with `EADDRINUSE`, while requests still reach the old
code and newly added endpoints return 404. After changing this command, rebuild
and recreate only the backend with the existing development overrides and
`--no-deps`; source hot reload does not update the container's `package.json`.

To return both applications to their production builds:

```sh
make docker ACTION=prod
```

This also starts only app services. Add `NO_BUILD=yes` to reuse existing images;
`DRY_RUN=yes` prints the exact commands without running Docker. Both helpers
require host Node.js/pnpm; with only Docker installed the development equivalent
is:

```sh
docker compose --env-file .docker/compose.env -f compose.yaml -f compose.dbeaver.yaml -f compose.watch.yaml build backend frontend
docker compose --env-file .docker/compose.env -f compose.yaml -f compose.dbeaver.yaml -f compose.watch.yaml up -d --no-deps --wait --wait-timeout 120 backend frontend
```

The development images were checked in temporary app containers on a separate
loopback port: both ran as `node` and became healthy, Vite updated a saved host
module in the browser without refreshing, and Nest recompiled/restarted after a
saved host file. Temporary containers and probe files were removed. Existing app
and PostgreSQL containers were not switched during this verification; database
access was limited to the read-only health query. Tooling tests check app-only
command plans, retained overrides and refusal when PostgreSQL is not running.

Omit `-f compose.dbeaver.yaml` if that file does not exist. For production, omit
`-f compose.watch.yaml`. These raw commands require an already running database
and do not execute migrations. The original `compose.dev.yaml` remains the
PostgreSQL-only option for apps running on the host, described in the root README.

```sh
make verify SCOPE=docker
```

Verification creates its own Compose project, random credentials, random loopback port and fresh database volume. It builds the real images, checks startup and privileges, bootstraps an admin, verifies persistence after recreating all containers, and runs the browser admin/designer workflows against production assets. It also checks Secure-cookie issuance on the private HTTP hop used after HTTPS termination; it does not provision or test an external TLS server. It removes its temporary stack and secrets on completion. Browser checks require installed dependencies and Playwright Chromium or Google Chrome. Set `PLAYWRIGHT_CHANNEL=chrome` to select Chrome; the helper detects it on macOS. Add `API_ONLY=yes` to skip browser checks.
