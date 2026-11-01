import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from './lib/process.mjs';

const allowedArguments = new Set(['--staged']);
const unknown = process.argv
  .slice(2)
  .filter((arg) => !allowedArguments.has(arg));
if (unknown.length) {
  console.error('Usage: node scripts/context-summary.mjs [--staged]');
  process.exit(2);
}

const staged = process.argv.includes('--staged');
const diffArguments = staged ? ['diff', '--cached'] : ['diff', 'HEAD'];

function git(...args) {
  const result = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    process.exit(result.status ?? 1);
  }
  return result.stdout;
}

const numstat = git(...diffArguments, '--numstat').trim();
const diff = git(...diffArguments, '--unified=0');
const untracked = staged
  ? []
  : git('ls-files', '--others', '--exclude-standard')
      .trim()
      .split('\n')
      .filter(Boolean);
const untrackedDiff = untracked
  .filter((path) => /\.(?:[cm]?[jt]sx?|json)$/.test(path))
  .filter((path) => statSync(resolve(root, path)).size <= 1024 * 1024)
  .flatMap((path) =>
    readFileSync(resolve(root, path), 'utf8')
      .split('\n')
      .map((line) => `+${line}`),
  )
  .join('\n');

console.log(staged ? 'Staged change summary' : 'Working-tree change summary');
console.log(numstat || '(no tracked changes)');
for (const path of untracked) console.log(`new\t${path}`);

const testTitles = new Set();
const apiRoutes = new Set();
for (const line of `${diff}\n${untrackedDiff}`.split('\n')) {
  if (!line.startsWith('+') && !line.startsWith('-')) continue;
  if (line.startsWith('+++') || line.startsWith('---')) continue;
  const testMatch = line.match(/\btest\(\s*[`'"]([^`'"]+)/);
  if (testMatch) testTitles.add(testMatch[1]);
  for (const match of line.matchAll(/\/api\/v1\/[A-Za-z0-9_:/{}.-]+/g))
    apiRoutes.add(match[0]);
}

if (testTitles.size) {
  console.log('\nChanged test titles');
  for (const title of [...testTitles].sort()) console.log(`- ${title}`);
}
if (apiRoutes.size) {
  console.log('\nChanged API routes');
  for (const route of [...apiRoutes].sort()) console.log(`- ${route}`);
}

const generated = [
  'docs/api/openapi.json',
  'apps/frontend/src/api/schema.d.ts',
].filter((path) =>
  [...numstat.split('\n'), ...untracked].some(
    (line) => line === path || line.endsWith(`\t${path}`),
  ),
);
if (generated.length) {
  console.log('\nGenerated artifacts changed');
  for (const path of generated) console.log(`- ${path}`);
  console.log(
    'Inspect their targeted diff; do not load the complete generated file.',
  );
}
