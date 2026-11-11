import { nonDatabaseEnvironment } from './lib/non-database-env.mjs';
import { reportFailure, run } from './lib/process.mjs';

try {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--skip-build'))
    throw new Error('Usage: node scripts/verify-backend.mjs [--skip-build]');

  const options = { env: nonDatabaseEnvironment(), capture: true };
  if (!args.includes('--skip-build')) {
    await run(
      'pnpm',
      ['--filter', '@promebel/backend', 'exec', 'prisma', 'generate'],
      {
        ...options,
        label: 'Prisma client generation (no database connection)',
      },
    );
    await run('pnpm', ['--filter', '@promebel/backend', 'build'], {
      ...options,
      label: 'backend build',
    });
  }
  // Explicit allowlist: never expand this to the database-writing test glob.
  await run(
    'pnpm',
    [
      '--filter',
      '@promebel/backend',
      'exec',
      'node',
      '--test',
      '--test-concurrency=1',
      'test/config.test.cjs',
      'test/blacklist-access.test.cjs',
      'test/assembly-settings.test.cjs',
      'test/contract-templates.test.cjs',
      'test/mattresses-access.test.cjs',
      'test/customers-page.test.cjs',
      'test/payments-access.test.cjs',
      'test/statistics.test.cjs',
      'test/users-list.test.cjs',
    ],
    { ...options, label: 'non-database backend tests' },
  );
  console.log(
    'PASS: backend fixtures verified; no database started or migrated.',
  );
} catch (error) {
  reportFailure(error);
}
