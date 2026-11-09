DOCKER ?= docker
ENV_FILE ?= .docker/compose.env
COMPOSE_FILES = -f compose.yaml
ifneq ($(wildcard compose.dbeaver.yaml),)
COMPOSE_FILES += -f compose.dbeaver.yaml
endif
COMPOSE = $(DOCKER) compose --env-file $(ENV_FILE) $(COMPOSE_FILES)
DEV_COMPOSE = $(COMPOSE) -f compose.watch.yaml
DEV_DATABASE_COMPOSE = $(DOCKER) compose -f compose.dev.yaml
APP_OPTIONS = $(if $(filter yes,$(NO_BUILD)),--no-build) $(if $(filter yes,$(DRY_RUN)),--dry-run)
VERIFY_DOCKER_OPTIONS = $(if $(filter yes,$(API_ONLY)),--api-only)
REQUIRE_ENV = test -f "$(ENV_FILE)" || { echo "Missing $(ENV_FILE). Run 'make docker ACTION=setup' first." >&2; exit 1; }

.DEFAULT_GOAL := help

.PHONY: help docker deploy db verify

help:
	@printf '%s\n' "Promebel commands"
	@printf '\n%s\n' "Command groups:"
	@printf '  %-38s %s\n' "make docker ACTION=<action>" "Docker stack and container operations"
	@printf '  %-38s %s\n' "make deploy [SCOPE=<scope>]" "Application deployment; default scope: apps"
	@printf '  %-38s %s\n' "make db ACTION=<action>" "Database setup, migrations and maintenance"
	@printf '  %-38s %s\n' "make verify [SCOPE=<scope>]" "Verification; default scope: ui"
	@printf '\n%s\n' "Actions and scopes:"
	@printf '  %-38s %s\n' "docker ACTION=" "setup | setup-container | up | down | dev | prod"
	@printf '  %-38s %s\n' "" "status | logs | logs-backend | restart-frontend | restart-backend"
	@printf '  %-38s %s\n' "deploy SCOPE=" "apps | ui | migrations"
	@printf '  %-38s %s\n' "db ACTION=" "setup | up | down | generate | migrate"
	@printf '  %-38s %s\n' "" "deploy | admin | reset | seed | backup"
	@printf '  %-38s %s\n' "verify SCOPE=" "ui | backend | local | api | db | docker | test-api | e2e"
	@printf '\n%s\n' "Common examples:"
	@printf '  %-38s %s\n' "make docker ACTION=up" "Start the complete application stack"
	@printf '  %-38s %s\n' "make docker ACTION=dev" "Switch app containers to development mode"
	@printf '  %-38s %s\n' "make deploy PULL=yes" "Pull and deploy application images"
	@printf '  %-38s %s\n' "make deploy SCOPE=ui" "Deploy only the frontend"
	@printf '  %-38s %s\n' "make db ACTION=migrate" "Create a migration (set MIGRATION_NAME=name)"
	@printf '  %-38s %s\n' "make db ACTION=reset" "Delete all application data, preserving schema"
	@printf '  %-38s %s\n' "make db ACTION=seed" "Populate an empty database with mock data"
	@printf '  %-38s %s\n' "make verify SCOPE=backend" "Verify in-memory backend fixtures without a database"
	@printf '  %-38s %s\n' "make verify SCOPE=api" "Verify database-backed API behavior (approval required)"
	@printf '\n%s\n' "Options:"
	@printf '  %-38s %s\n' "PULL=yes" "Pull with fast-forward before deployment"
	@printf '  %-38s %s\n' "MODE=local" "Run reset/seed against the local backend connection"
	@printf '  %-38s %s\n' "MODE=docker" "Create the administrator through Docker"
	@printf '  %-38s %s\n' "NO_BUILD=yes" "Reuse images for Docker mode switches or UI deployment"
	@printf '  %-38s %s\n' "DRY_RUN=yes" "Print Docker mode-switch or UI deployment commands"
	@printf '  %-38s %s\n' "API_ONLY=yes" "Skip browser checks in Docker verification"
	@printf '  %-38s %s\n' "GREP='pattern'" "Filter UI verification cases"

docker:
	@set -e; \
	case "$(ACTION)" in \
		setup) node scripts/setup-docker.mjs --allow-database-changes ;; \
		setup-container) \
			$(DOCKER) run --rm --user "$$(id -u):$$(id -g)" \
				--mount "type=bind,src=$(CURDIR),dst=/workspace" --workdir /workspace \
				node:24-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 \
				node scripts/setup-docker.mjs --allow-database-changes ;; \
		up) node scripts/compose.mjs up --allow-database-changes ;; \
		down) node scripts/compose.mjs down --allow-database-changes ;; \
		dev|prod) node scripts/docker-apps.mjs "$(ACTION)" $(APP_OPTIONS) ;; \
		status) $(REQUIRE_ENV); $(COMPOSE) ps -a ;; \
		logs) $(REQUIRE_ENV); $(COMPOSE) logs --tail=200 --follow backend frontend ;; \
		logs-backend) $(REQUIRE_ENV); $(COMPOSE) logs --tail=200 backend ;; \
		restart-frontend) $(REQUIRE_ENV); $(COMPOSE) restart frontend ;; \
		restart-backend) \
			$(REQUIRE_ENV); \
			$(DEV_COMPOSE) build backend; \
			$(DEV_COMPOSE) up -d --no-deps --wait --wait-timeout 120 backend ;; \
		*) echo "Usage: make docker ACTION=setup|setup-container|up|down|dev|prod|status|logs|logs-backend|restart-frontend|restart-backend" >&2; exit 2 ;; \
	esac

deploy:
	@set -e; \
	if [ "$(PULL)" = "yes" ]; then \
		test -z "$$(git status --porcelain --untracked-files=no)" || { echo "Tracked files have local changes; refusing to pull." >&2; exit 1; }; \
		git pull --ff-only; \
	fi; \
	case "$(if $(SCOPE),$(SCOPE),apps)" in \
		apps) \
			$(REQUIRE_ENV); \
			$(COMPOSE) build backend frontend; \
			$(COMPOSE) up -d --no-deps --force-recreate --wait backend frontend ;; \
		ui) node scripts/deploy-ui.mjs $(APP_OPTIONS) ;; \
		migrations) \
			$(REQUIRE_ENV); \
			$(COMPOSE) up --build -d --wait ;; \
		*) echo "Usage: make deploy SCOPE=apps|ui|migrations [PULL=yes]" >&2; exit 2 ;; \
	esac

db:
	@set -e; \
	case "$(ACTION)" in \
		setup) node scripts/setup-env.mjs --allow-database-changes ;; \
		up) $(DEV_DATABASE_COMPOSE) up -d --wait ;; \
		down) $(DEV_DATABASE_COMPOSE) down ;; \
		generate) pnpm --filter @promebel/backend exec prisma generate ;; \
		migrate) \
			test -n "$(MIGRATION_NAME)" || { echo "MIGRATION_NAME is required." >&2; exit 2; }; \
			node scripts/with-database-approval.mjs \
				"Generate a named migration and apply development schema changes." -- \
				pnpm --filter @promebel/backend exec prisma migrate dev --name "$(MIGRATION_NAME)" \
				--allow-database-changes ;; \
		deploy) \
			node scripts/with-database-approval.mjs \
				"Apply committed migrations to the configured database." -- \
				pnpm --filter @promebel/backend exec prisma migrate deploy \
				--allow-database-changes ;; \
		admin) \
			if [ "$(MODE)" = "docker" ]; then \
				node scripts/compose.mjs admin --allow-database-changes; \
			else \
				node scripts/with-database-approval.mjs \
					"Create an administrator in the configured database." -- \
					pnpm --filter @promebel/backend exec tsx scripts/create-admin.ts \
					--allow-database-changes; \
			fi ;; \
		reset|seed) \
			if [ "$(MODE)" = "local" ]; then \
				script=database-reset; \
				if [ "$(ACTION)" = "seed" ]; then script=demo-reset; fi; \
				node scripts/with-database-approval.mjs \
					"Clear application data or populate an empty database with mock records." -- \
					pnpm --filter @promebel/backend exec tsx "src/scripts/$$script.ts" \
					--allow-database-changes; \
			else \
				action=db-reset; \
				if [ "$(ACTION)" = "seed" ]; then action=seed; fi; \
				node scripts/compose.mjs "$$action" --allow-database-changes; \
			fi ;; \
		backup) \
			$(REQUIRE_ENV); \
			mkdir -p backups; chmod 700 backups; \
			timestamp="$$(date +%Y%m%d-%H%M%S)"; \
			file="backups/promebel-$$timestamp.dump"; \
			$(COMPOSE) exec -T postgres pg_dump -U postgres -d promebel \
				--format=custom --no-owner --no-acl > "$$file"; \
			chmod 600 "$$file"; echo "Created $$file" ;; \
		*) echo "Usage: make db ACTION=setup|up|down|generate|migrate|deploy|admin|reset|seed|backup" >&2; exit 2 ;; \
	esac

verify:
	@set -e; \
	case "$(if $(SCOPE),$(SCOPE),ui)" in \
		ui) \
			if [ -n "$(GREP)" ]; then node scripts/verify-ui.mjs --grep "$(GREP)"; else node scripts/verify-ui.mjs; fi ;; \
		backend) node scripts/verify-backend.mjs ;; \
		local) python3 scripts/verify-local.py --allow-database-changes ;; \
		api) python3 scripts/verify-local.py --scope api --allow-database-changes ;; \
		db) python3 scripts/verify-local.py --scope db --allow-database-changes ;; \
		docker) node scripts/verify-docker.mjs $(VERIFY_DOCKER_OPTIONS) --allow-database-changes ;; \
		test-api) \
			pnpm --filter @promebel/backend build; \
			node scripts/with-database-approval.mjs \
				"Write API fixtures in a dedicated test database." -- \
				pnpm --filter @promebel/backend exec node --test --test-concurrency=1 \
				$(CURDIR)/apps/backend/test/*.test.cjs --allow-database-changes ;; \
		e2e) \
			node scripts/with-database-approval.mjs \
				"Write users, orders and sessions through the test API." -- \
				pnpm exec playwright test --config playwright.config.ts \
				--allow-database-changes ;; \
		*) echo "Usage: make verify SCOPE=ui|backend|local|api|db|docker|test-api|e2e" >&2; exit 2 ;; \
	esac
