import { reportFailure, run } from './lib/process.mjs';

try {
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (
      /DATABASE|^PG|^ADMIN_|^E2E_|^PROMEBEL_DATABASE_|^API_PROXY_TARGET$/.test(
        name,
      )
    )
      delete env[name];
  }
  const options = { env, capture: true };
  // These checks neither generate shared artifacts nor start database services.
  const checks = await Promise.allSettled([
    run('pnpm', ['--filter', '@promebel/frontend', 'typecheck'], {
      ...options,
      label: 'frontend typecheck',
    }),
    run('pnpm', ['exec', 'tsc', '-p', 'tests/ui/tsconfig.json'], {
      ...options,
      label: 'UI fixture typecheck',
    }),
    run(
      'pnpm',
      [
        'exec',
        'eslint',
        'apps/frontend/src',
        'tests/ui',
        'playwright.ui.config.ts',
        'scripts',
        'tests/tooling',
      ],
      { ...options, label: 'ESLint' },
    ),
    run(
      'pnpm',
      [
        'exec',
        'prettier',
        '--check',
        'apps/frontend/src',
        'tests/ui',
        'playwright.ui.config.ts',
        'scripts/**/*.mjs',
        'tests/tooling',
      ],
      { ...options, label: 'Prettier' },
    ),
    run('pnpm', ['test:tooling'], { ...options, label: 'tooling tests' }),
  ]);
  const failures = checks.filter((result) => result.status === 'rejected');
  if (failures.length)
    throw new AggregateError(
      failures.map((result) => result.reason),
      `${failures.length} UI verification check(s) failed.`,
    );
  await run('pnpm', ['test:ui', ...process.argv.slice(2)], {
    ...options,
    label: 'Playwright UI tests',
  });
  await run(process.execPath, ['scripts/ui-artifact-manifest.mjs'], {
    ...options,
    label: 'UI artifact manifest',
  });
  console.log(
    'PASS: UI verified with in-memory API fixtures; no backend or database started.',
  );
} catch (error) {
  reportFailure(error);
}
