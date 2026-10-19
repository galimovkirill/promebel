import { requireDatabaseApproval } from './lib/database-approval.mjs';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
process.argv = process.argv
  .slice(0, 2)
  .concat(
    requireDatabaseApproval(
      'Create Docker database configuration and credentials.',
    ),
  );

const directory = resolve(
  process.argv[2] ?? fileURLToPath(new URL('../.docker', import.meta.url)),
);
const secretDirectory = resolve(directory, 'secrets');
const names = [
  'postgres_password',
  'db_owner_password',
  'db_app_password',
  'migration_database_url',
  'app_database_url',
  'session_secret',
];
const configuration = resolve(directory, 'compose.env');
const paths = [
  configuration,
  ...names.map((name) => resolve(secretDirectory, name)),
];
if (paths.some((path) => existsSync(path))) {
  if (paths.every((path) => existsSync(path))) {
    console.log(
      'Docker configuration already exists; left all credentials unchanged.',
    );
    process.exit(0);
  }
  throw new Error(
    'Docker configuration is incomplete. Restore missing files; existing credentials were not overwritten.',
  );
}
mkdirSync(directory, { recursive: true, mode: 0o700 });
mkdirSync(secretDirectory, { recursive: true, mode: 0o700 });
const ownerPassword = randomBytes(32).toString('hex');
const appPassword = randomBytes(32).toString('hex');
const secrets = {
  postgres_password: randomBytes(32).toString('hex'),
  db_owner_password: ownerPassword,
  db_app_password: appPassword,
  migration_database_url: `postgresql://promebel_owner:${ownerPassword}@postgres:5432/promebel`,
  app_database_url: `postgresql://promebel_app:${appPassword}@postgres:5432/promebel`,
  session_secret: randomBytes(32).toString('hex'),
};
for (const [name, value] of Object.entries(secrets)) {
  // A private parent directory protects host access. Compose mounts individual
  // files with source permissions, so 0444 lets non-root containers read them.
  writeFileSync(resolve(secretDirectory, name), value + '\n', {
    flag: 'wx',
    mode: 0o444,
  });
}
writeFileSync(
  configuration,
  [
    'WEB_PORT=8080',
    'BIND_ADDRESS=127.0.0.1',
    'APP_ORIGIN=http://localhost:8080',
    'COOKIE_SECURE=false',
    'ALLOW_INSECURE_HTTP=false',
    'PUBLIC_SCHEME=http',
    'TRUST_PROXY=1',
    '',
  ].join('\n'),
  { flag: 'wx', mode: 0o600 },
);
console.log(
  'Created private Docker configuration and random credentials. No existing database was changed.',
);
