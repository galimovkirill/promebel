#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { isGeneratedReviewReport } from './review-report-path.mjs';

const MAX_BUFFER = 512 * 1024 * 1024;

function git(args, encoding = null) {
  return execFileSync('git', args, {
    cwd: repositoryRoot,
    encoding,
    maxBuffer: MAX_BUFFER,
  });
}

const repositoryRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
}).trim();
const head = git(['rev-parse', 'HEAD'], 'utf8').trim();
const status = git(
  ['status', '--short', '--untracked-files=all'],
  'utf8',
).trimEnd();
const trackedDiff = git(['diff', '--binary', 'HEAD', '--']);
const untrackedOutput = git([
  'ls-files',
  '--others',
  '--exclude-standard',
  '-z',
  '--',
]);
const untrackedPaths = untrackedOutput
  .toString('utf8')
  .split('\0')
  .filter(Boolean)
  .filter((path) => !isGeneratedReviewReport(path))
  .sort();

const digest = createHash('sha256');
digest.update('head\0');
digest.update(head);
digest.update('\0tracked-diff\0');
digest.update(trackedDiff);

const untracked = untrackedPaths.map((path) => {
  const absolutePath = resolve(repositoryRoot, path);
  const stats = lstatSync(absolutePath);
  const type = stats.isSymbolicLink() ? 'symlink' : 'file';
  const mode = (stats.mode & 0o7777).toString(8).padStart(4, '0');
  const contents = stats.isSymbolicLink()
    ? Buffer.from(readlinkSync(absolutePath))
    : readFileSync(absolutePath);
  const sha256 = createHash('sha256').update(contents).digest('hex');
  digest.update('\0untracked-path\0');
  digest.update(path);
  digest.update('\0untracked-type\0');
  digest.update(type);
  digest.update('\0untracked-mode\0');
  digest.update(mode);
  digest.update('\0untracked-contents\0');
  digest.update(contents);
  return { path, type, mode, sha256 };
});

const result = {
  repositoryRoot,
  head,
  digest: digest.digest('hex'),
  trackedDiffSha256: createHash('sha256').update(trackedDiff).digest('hex'),
  status,
  untracked,
};

process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
