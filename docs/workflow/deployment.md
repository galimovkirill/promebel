# Deployment workflow

## Diagnose the runtime before changing it

When the requested outcome includes visible changes in a running application,
record its URL, host Vite versus Docker, development versus production mode,
checkout/source mount, and Compose project. A fixture test proves source behavior;
it does not prove which build is served at the user's URL.

For Docker, `make docker ACTION=status` uses the repository's environment file
and overrides. Inspect only the relevant container's image, Compose project and
working-directory labels, mounts and command when needed. Avoid dumping complete
container configuration or environment variables, which can expose secrets.

| Symptom                                | Check first                                                       | Appropriate next step when authorized                                                   |
| -------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| UI change absent                       | Correct URL/project; source mount or compiled image; served asset | Development source should reload; compiled frontend needs `make deploy SCOPE=ui`        |
| New endpoint returns 404               | Backend source/build and running mode; proxy target               | Rebuild/recreate the affected app; UI fixture success cannot prove backend availability |
| Dependency missing in Docker           | Image built from current manifest and lockfile                    | Rebuild in the intended mode; restarting an old image cannot install a dependency       |
| Host checks cannot load a package      | Correct Node/pnpm versions and pinned dependencies                | Restore with `pnpm install --frozen-lockfile` in the host checkout                      |
| Restart succeeds but wrong app remains | Compose project and working directory                             | Target the correct project before retrying                                              |

Development mounts cover application source, not package manifests or installed
dependencies. `make docker ACTION=dev` rebuilds both development app images;
`make docker ACTION=prod` builds production images. Choose the intended mode
explicitly. For app updates in production, `make deploy` rebuilds/recreates both
apps without dependencies. Do not use a mode switch as a generic restart.

Make one targeted correction, then check the originally affected URL/behavior.
Preserve database services and existing configuration. Implementation approval
does not by itself request deployment; deploy only when included in the task.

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
