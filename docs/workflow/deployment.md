# Deployment workflow

For live-source development against an already running approved PostgreSQL
stack, use `make docker ACTION=dev`. Return both applications to compiled images
with `make docker ACTION=prod`. These commands use `--no-deps`, preserve Compose
overrides, and do not initialize or migrate the database.

After UI checks and visual review, deploy only the frontend:

```sh
make deploy SCOPE=ui
```

This builds the frontend once and starts only `frontend` with `--no-deps
--wait`. It retains `.docker/compose.env` and includes
`compose.dbeaver.yaml` when present. Existing backend and database services must
already be running.

`make deploy SCOPE=ui DRY_RUN=yes` prints the plan without Docker. Use
`NO_BUILD=yes` only when the same source has already produced the selected
image. Inspect active application image tags and preserve the selected
development/production mode and Compose overrides.

Full-stack startup, migration deployment, database administration and shutdown
are database-related actions and require the approval described in
[the database workflow](database.md). See [Docker operations](../docker/README.md)
for topology, configuration, backup and production details.
