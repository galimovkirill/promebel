import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const script = resolve(
  '.agents/skills/promebel-working-tree-review/scripts/fingerprint-working-tree.mjs',
);

function run(cwd, command, args = []) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' });
}

function fingerprint(cwd) {
  return JSON.parse(run(cwd, process.execPath, [script]));
}

test('fingerprint hashes review configuration but ignores generated reports', () => {
  const repository = mkdtempSync(join(tmpdir(), 'promebel-fingerprint-'));
  run(repository, 'git', ['init', '--quiet']);
  run(repository, 'git', ['config', 'user.email', 'test@example.com']);
  run(repository, 'git', ['config', 'user.name', 'Test']);
  writeFileSync(join(repository, 'tracked.txt'), 'base\n');
  run(repository, 'git', ['add', 'tracked.txt']);
  run(repository, 'git', ['commit', '--quiet', '-m', 'base']);
  mkdirSync(join(repository, '.agents/reviews'), { recursive: true });

  const initial = fingerprint(repository);
  writeFileSync(join(repository, '.agents/reviews/.gitignore'), '*.tmp\n');
  const withConfiguration = fingerprint(repository);
  assert.notEqual(withConfiguration.digest, initial.digest);
  assert.deepEqual(
    withConfiguration.untracked.map(({ path }) => path),
    ['.agents/reviews/.gitignore'],
  );

  writeFileSync(
    join(repository, '.agents/reviews/20261029-224027-working-tree-review.md'),
    '# Generated report\n',
  );
  const withReport = fingerprint(repository);
  assert.equal(withReport.digest, withConfiguration.digest);
  assert.deepEqual(withReport.untracked, withConfiguration.untracked);
});
