import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  chmodSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { nonDatabaseEnvironment } from '../../scripts/lib/non-database-env.mjs';
import { root } from '../../scripts/lib/process.mjs';

test('fixture environment strips working connections without changing the parent', () => {
  const source = {
    PATH: '/bin',
    DATABASE_URL: 'private',
    DATABASE_URL_FILE: 'private',
    TEST_DATABASE_URL: 'private',
    PGHOST: 'private',
    ADMIN_PASSWORD: 'private',
    E2E_ADMIN_EMAIL: 'private',
    PROMEBEL_DATABASE_CHANGES_APPROVED: '1',
    API_PROXY_TARGET: 'private',
  };
  assert.deepEqual(nonDatabaseEnvironment(source), { PATH: '/bin' });
  assert.equal(source.DATABASE_URL, 'private');
});

test('backend verification builds once, selects only safe suites and strips inherited DB settings', () => {
  const directory = mkdtempSync(join(tmpdir(), 'promebel-backend-runner-'));
  const calls = join(directory, 'calls.jsonl');
  const fakePnpm = join(directory, 'pnpm');
  writeFileSync(
    fakePnpm,
    `#!/usr/bin/env node
const { appendFileSync } = require('node:fs');
appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args: process.argv.slice(2), leaked: ['DATABASE_URL', 'TEST_DATABASE_URL', 'PGHOST', 'ADMIN_PASSWORD', 'PROMEBEL_DATABASE_CHANGES_APPROVED'].filter(key => key in process.env) }) + '\\n');
`,
  );
  chmodSync(fakePnpm, 0o700);
  const env = {
    ...process.env,
    PATH: `${directory}:${process.env.PATH}`,
    DATABASE_URL: 'private',
    TEST_DATABASE_URL: 'private',
    PGHOST: 'private',
    ADMIN_PASSWORD: 'private',
    PROMEBEL_DATABASE_CHANGES_APPROVED: '1',
  };
  try {
    const result = spawnSync(process.execPath, ['scripts/verify-backend.mjs'], {
      cwd: root,
      env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const commands = readFileSync(calls, 'utf8')
      .trim()
      .split('\n')
      .map(JSON.parse);
    assert.equal(commands.length, 3);
    assert.deepEqual(commands[0].args.slice(-2), ['prisma', 'generate']);
    assert.equal(commands[1].args.at(-1), 'build');
    assert.deepEqual(commands[2].args.slice(-9), [
      'test/config.test.cjs',
      'test/blacklist-access.test.cjs',
      'test/assembly-settings.test.cjs',
      'test/contract-templates.test.cjs',
      'test/mattresses-access.test.cjs',
      'test/customers-page.test.cjs',
      'test/payments-access.test.cjs',
      'test/statistics.test.cjs',
      'test/users-list.test.cjs',
    ]);
    assert.ok(commands.every((command) => command.leaked.length === 0));
    const rerun = spawnSync(
      process.execPath,
      ['scripts/verify-backend.mjs', '--skip-build'],
      { cwd: root, env, encoding: 'utf8' },
    );
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.equal(readFileSync(calls, 'utf8').trim().split('\n').length, 4);
    const rejected = spawnSync(
      process.execPath,
      ['scripts/verify-backend.mjs', 'test/orders.test.cjs'],
      { cwd: root, env, encoding: 'utf8' },
    );
    assert.equal(rejected.status, 1);
    assert.equal(readFileSync(calls, 'utf8').trim().split('\n').length, 4);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
