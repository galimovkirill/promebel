"""Run a scoped verification against disposable PostgreSQL after user approval."""
import argparse
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--scope', choices=['full', 'api', 'db'], default='full')
parser.add_argument('--api-only', action='store_true', help='Compatibility alias for --scope api.')
parser.add_argument('--allow-database-changes', action='store_true', help='Acknowledge prior user approval for disposable database creation, migrations, fixtures and cleanup.')
args = parser.parse_args()
if not args.allow_database_changes and os.environ.get('PROMEBEL_DATABASE_CHANGES_APPROVED') != '1':
    parser.exit(1, 'Database approval required: verification creates temporary databases, applies existing migrations, writes test data and removes the temporary cluster.\nAGENTS.md requires explicit user approval first. After approval, run the corresponding Make target.\n')
scope = 'api' if args.api_only else args.scope
project = Path(__file__).resolve().parent.parent
pg_ctl = shutil.which('pg_ctl') or '/Library/PostgreSQL/17/bin/pg_ctl'
pg_bin = Path(os.environ.get('PG_BIN', str(Path(pg_ctl).parent)))
if not (pg_bin / 'initdb').exists():
    raise SystemExit('Install local PostgreSQL tools or set PG_BIN to their directory.')

print(f'Approved {scope} verification: disposable PostgreSQL only; existing migrations, test fixtures, and cluster cleanup.', flush=True)
temporary = Path(tempfile.mkdtemp(prefix='promebel-tests-'))
data_dir = temporary / 'data'
socket_dir = temporary / 'socket'
socket_dir.mkdir(mode=0o700)
with socket.socket() as port_probe:
    port_probe.bind(('127.0.0.1', 0))
    pg_port = port_probe.getsockname()[1]

test_env = dict(os.environ)
# Do not let developer secrets override the disposable database or test sessions.
for name in ['DATABASE_URL_FILE', 'SESSION_SECRET_FILE', 'ADMIN_PASSWORD_FILE']:
    test_env.pop(name, None)
test_env.update({
    'DATABASE_URL': f'postgresql://schema_check@127.0.0.1:{pg_port}/promebel_test',
    'SESSION_SECRET': secrets.token_hex(32),
    'NODE_ENV': 'test',
    'APP_ORIGIN': 'http://localhost:5173',
    'DOCUMENT_TEMPLATE_OVERRIDE_DIR': str(temporary / 'templates'),
    'DOCUMENT_STORAGE_DIR': str(temporary / 'documents'),
    'ADMIN_EMAIL': 'initial-admin@example.test',
    'ADMIN_FIRST_NAME': 'Тестовый',
    'ADMIN_LAST_NAME': 'Администратор',
    'ADMIN_PASSWORD': secrets.token_urlsafe(24),
    'PROMEBEL_DATABASE_CHANGES_APPROVED': '1',
})
test_env['TEST_DATABASE_URL'] = test_env['DATABASE_URL']
test_env['E2E_ADMIN_EMAIL'] = test_env['ADMIN_EMAIL']
test_env['E2E_ADMIN_PASSWORD'] = test_env['ADMIN_PASSWORD']
if 'PLAYWRIGHT_CHANNEL' not in test_env and Path('/Applications/Google Chrome.app').exists():
    test_env['PLAYWRIGHT_CHANNEL'] = 'chrome'
started = False

def run(command, *, quiet=False, overrides=None):
    command_env = dict(test_env)
    command_env.update(overrides or {})
    subprocess.run([str(part) for part in command], cwd=project, env=command_env,
                   check=True, stdout=subprocess.DEVNULL if quiet else None)

try:
    run([pg_bin / 'initdb', '-D', data_dir, '--encoding=UTF8', '--locale=C', '--auth=trust', '--username=schema_check'], quiet=True)
    # Match the working database: Prisma's pg adapter expects UTC timestamps.
    run([pg_bin / 'pg_ctl', '-D', data_dir, '-l', temporary / 'server.log', '-o',
         f'-F -k {socket_dir} -h 127.0.0.1 -p {pg_port} -c timezone=UTC', '-w', 'start'], quiet=True)
    started = True
    run([pg_bin / 'createdb', '-h', '127.0.0.1', '-p', pg_port, '-U', 'schema_check', 'promebel_test'])
    run(['make', 'db', 'ACTION=deploy'])
    if scope in ['db', 'full']:
        run([pg_bin / 'createdb', '-h', '127.0.0.1', '-p', pg_port, '-U', 'schema_check', 'schema_document_test'])
        run([pg_bin / 'psql', '-X', '-h', '127.0.0.1', '-p', pg_port, '-U', 'schema_check', '-d', 'schema_document_test',
             '-v', 'ON_ERROR_STOP=1', '-f', project / 'docs/database/schema.sql'], quiet=True)
        run(['pnpm', '--filter', '@promebel/backend', 'exec', 'prisma', 'migrate', 'diff',
             '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code'])
        run(['pnpm', '--filter', '@promebel/backend', 'exec', 'node', '--test', 'test/orders-migration.test.cjs'])
    if scope in ['api', 'full']:
        run(['make', 'db', 'ACTION=generate'])
        # OpenAPI export compiles the backend once; subsequent API tests use that output.
        run(['pnpm', 'api:generate'])
        run(['pnpm', '--filter', '@promebel/backend', 'typecheck'])
        run(['pnpm', 'exec', 'eslint', 'apps/backend'])
        # Reuse the backend compiled by OpenAPI export; fixtures need no database.
        run(['node', 'scripts/verify-backend.mjs', '--skip-build'])
        if scope == 'full':
            run(['make', 'db', 'ACTION=admin'])
            repeated = subprocess.run(['make', 'db', 'ACTION=admin'], cwd=project, env=test_env,
                                      capture_output=True, text=True)
            if repeated.returncode == 0 or 'An admin already exists' not in repeated.stderr:
                raise RuntimeError('Repeated admin bootstrap did not refuse correctly.')
        run(['pnpm', '--filter', '@promebel/backend', 'exec', 'node', '--test', '--test-concurrency=1',
             'test/attachments.test.cjs', 'test/auth-users.test.cjs', 'test/blacklist.test.cjs',
             'test/orders.test.cjs',
             'test/settings.test.cjs', 'test/showrooms.test.cjs', 'test/mattresses.test.cjs',
             'test/contract-template-variables.test.cjs'])
        demo_reset_environment = {
            'DEMO_ADMIN_EMAIL': 'verification-admin@example.test',
            'DEMO_PASSWORD': 'Verification-demo-password-42',
            'DATABASE_RESET_CONFIRM': 'УДАЛИТЬ ВСЕ ДАННЫЕ',
        }
        for _ in range(2):
            for _ in range(2):
                run(['make', 'db', 'ACTION=reset', 'MODE=local'], overrides=demo_reset_environment)
                run(['pnpm', '--filter', '@promebel/backend', 'exec', 'node', '--test',
                     'test/database-reset.test.cjs'])
            run(['make', 'db', 'ACTION=seed', 'MODE=local'], overrides=demo_reset_environment)
            repeated_seed = subprocess.run(
                ['make', 'db', 'ACTION=seed', 'MODE=local'], cwd=project,
                env={**test_env, **demo_reset_environment}, capture_output=True, text=True)
            if repeated_seed.returncode == 0 or 'База данных не пуста' not in repeated_seed.stderr:
                raise RuntimeError('Seed did not refuse a populated database.')
            run(['pnpm', '--filter', '@promebel/backend', 'exec', 'node', '--test',
                 'test/demo-reset.test.cjs'], overrides=demo_reset_environment)
    if scope == 'full':
        run(['pnpm', '--filter', '@promebel/frontend', 'build'], overrides={'NODE_ENV': 'production'})
        run(['make', 'verify', 'SCOPE=e2e'], overrides={
            'E2E_ADMIN_EMAIL': demo_reset_environment['DEMO_ADMIN_EMAIL'],
            'E2E_ADMIN_PASSWORD': demo_reset_environment['DEMO_PASSWORD'],
        })
    print(f'PASS: {scope} verification completed against disposable PostgreSQL.', flush=True)
finally:
    if started:
        stopped = subprocess.run([str(pg_bin / 'pg_ctl'), '-D', str(data_dir), '-m', 'immediate', '-w', 'stop'],
                                 stdout=subprocess.DEVNULL)
        if stopped.returncode == 0:
            shutil.rmtree(temporary)
    else:
        shutil.rmtree(temporary)
