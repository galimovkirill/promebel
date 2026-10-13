import { requireDatabaseApproval } from './lib/database-approval.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
process.argv = process.argv
  .slice(0, 2)
  .concat(
    requireDatabaseApproval('Create local database connection configuration.'),
  );

try {
  const template = readFileSync(
    new URL('../.env.example', import.meta.url),
    'utf8',
  );
  const contents = template.replace(
    'replace-with-a-random-secret-at-least-32-characters-long',
    randomBytes(32).toString('hex'),
  );
  writeFileSync(new URL('../.env', import.meta.url), contents, {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(
    'Created .env with a random session secret. Adjust DATABASE_URL for your database.',
  );
} catch (error) {
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 'EEXIST'
  ) {
    console.log('.env already exists; left it unchanged.');
  } else {
    throw error;
  }
}
