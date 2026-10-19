DOCKER ?= docker
ENV_FILE ?= .docker/compose.env
COMPOSE = $(DOCKER) compose --env-file $(ENV_FILE)

.DEFAULT_GOAL := help

.PHONY: help require-env pull build deploy update status logs logs-backend backup deploy-migrations update-migrations

help:
	@echo "Promebel deployment commands:"
	@echo "  make update              Pull and deploy applications only (no migrations)"
	@echo "  make deploy              Rebuild and recreate applications (no Git pull)"
	@echo "  make status              Show all Compose service states"
	@echo "  make logs                Follow backend and frontend logs"
	@echo "  make logs-backend        Show the last 200 backend log lines"
	@echo "  make backup              Create a timestamped PostgreSQL dump"
	@echo "  make update-migrations DATABASE_CHANGES_APPROVED=yes"
	@echo "                           Pull and deploy with approved migrations"

require-env:
	@test -f "$(ENV_FILE)" || { echo "Missing $(ENV_FILE). Run Docker setup first." >&2; exit 1; }

pull:
	@test -z "$$(git status --porcelain --untracked-files=no)" || { echo "Tracked files have local changes; refusing to pull." >&2; exit 1; }
	git pull --ff-only

build: require-env
	$(COMPOSE) build backend frontend

deploy: build
	$(COMPOSE) up -d --no-deps --force-recreate --wait backend frontend

update: pull deploy

status: require-env
	$(COMPOSE) ps -a

logs: require-env
	$(COMPOSE) logs --tail=200 --follow backend frontend

logs-backend: require-env
	$(COMPOSE) logs --tail=200 backend

backup: require-env
	@mkdir -p backups && chmod 700 backups
	@timestamp="$$(date +%Y%m%d-%H%M%S)"; \
		file="backups/promebel-$$timestamp.dump"; \
		$(COMPOSE) exec -T postgres pg_dump -U postgres -d promebel \
			--format=custom --no-owner --no-acl > "$$file" && \
		chmod 600 "$$file" && echo "Created $$file"

deploy-migrations: require-env
	@test "$(DATABASE_CHANGES_APPROVED)" = "yes" || { \
		echo "Refusing database deployment without explicit approval." >&2; \
		echo "After reviewing migrations and running 'make backup', use:" >&2; \
		echo "  make deploy-migrations DATABASE_CHANGES_APPROVED=yes" >&2; \
		exit 1; \
	}
	$(COMPOSE) up --build -d --wait

update-migrations: pull deploy-migrations
