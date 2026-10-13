#!/bin/sh
set -eu

# Runs only for a new data volume. psql variables quote passwords as SQL values.
psql --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    --set=owner_password="$(cat /run/secrets/db_owner_password)" \
    --set=app_password="$(cat /run/secrets/db_app_password)" <<'SQL'
CREATE ROLE promebel_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'owner_password';
CREATE ROLE promebel_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
ALTER DATABASE promebel OWNER TO promebel_owner;
ALTER SCHEMA public OWNER TO promebel_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO promebel_app;
ALTER DEFAULT PRIVILEGES FOR ROLE promebel_owner IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO promebel_app;
ALTER DEFAULT PRIVILEGES FOR ROLE promebel_owner IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO promebel_app;
SQL
