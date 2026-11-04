import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { readUsageFile, usageReport } from '../../scripts/lib/codex-usage.mjs';
import { root } from '../../scripts/lib/process.mjs';

const tokens = (input, cached, output, reasoning = 0) => ({
  input_tokens: input,
  cached_input_tokens: cached,
  output_tokens: output,
  reasoning_output_tokens: reasoning,
  total_tokens: input + output,
});
const record = (type, payload) => JSON.stringify({ type, payload });
const meta = (id, cwd, source = 'vscode') =>
  record('session_meta', {
    id,
    cwd,
    source,
    timestamp: '2026-11-01T12:00:00Z',
    base_instructions: 'PRIVATE INSTRUCTIONS',
    title: 'PRIVATE TITLE',
  });
const request = (value, total = value) =>
  record('token_usage_record', {
    usage: value,
    thread_token_usage: total,
  });
const count = (value) =>
  record('event_msg', {
    type: 'token_count',
    info: { total_token_usage: value },
  });

test('request counters are counted once; cumulative events and private content are excluded', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'promebel-usage-'));
  try {
    const path = join(directory, 'session.jsonl');
    await writeFile(
      path,
      [
        meta('root', root),
        request(tokens(100, 80, 10, 3)),
        count(tokens(100, 80, 10, 3)),
        count(tokens(100, 80, 10, 3)),
        record('response_item', {
          type: 'message',
          content: [{ text: 'PRIVATE PROMPT' }],
        }),
        record('response_item', {
          type: 'function_call',
          arguments: 'PRIVATE TOOL',
        }),
        record('compacted', { text: 'PRIVATE SUMMARY' }),
        request(tokens(50, 40, 5, 2), tokens(150, 120, 15, 5)),
        '{incomplete',
      ].join('\n'),
    );
    const result = await readUsageFile(path);
    assert.deepEqual(result.usage, tokens(150, 120, 15, 5));
    assert.equal(result.requests, 2);
    assert.equal(result.toolCalls, 1);
    assert.equal(result.compactions, 1);
    assert.equal(result.malformedLines, 1);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
    assert.deepEqual(result.warnings, [
      'malformed or incomplete JSONL lines skipped',
    ]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('fallback uses only the last cumulative counter; invalid requests and drift are visible', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'promebel-usage-'));
  try {
    const path = join(directory, 'session.jsonl');
    await writeFile(
      path,
      [
        meta('root', root),
        count(tokens(10, 5, 1)),
        count(tokens(20, 10, 2)),
      ].join('\n'),
    );
    const fallback = await readUsageFile(path);
    assert.equal(fallback.measurement, 'cumulative-fallback');
    assert.deepEqual(fallback.usage, tokens(20, 10, 2));
    await writeFile(
      path,
      [
        meta('root', root),
        request(tokens(5, 6, 1)),
        request(tokens(10, 5, 1), tokens(20, 10, 2)),
      ].join('\n'),
    );
    const drift = await readUsageFile(path);
    assert.equal(drift.invalidUsageRecords, 1);
    assert.deepEqual(drift.usage, tokens(10, 5, 1));
    assert.ok(
      drift.warnings.includes('request sum differs from final thread counter'),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('project boundaries, agent groups, dates and duplicate snapshots do not inflate totals', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'promebel-usage-'));
  const sessionsDirectory = join(directory, 'sessions');
  await mkdir(sessionsDirectory);
  try {
    const items = [
      ['root', root, 'vscode', 100],
      ['root', root, 'vscode', 200],
      ['child', join(root, 'apps'), { subagent: { thread_spawn: {} } }, 30],
      [
        'guardian',
        root,
        JSON.stringify({ subagent: { other: 'guardian' } }),
        40,
      ],
      ['sibling', `${resolve(root)}-other`, 'vscode', 500],
      ['ancestor', join(root, '..'), 'vscode', 600],
    ];
    for (const [index, [id, cwd, source, amount]] of items.entries())
      await writeFile(
        join(sessionsDirectory, `${index}.jsonl`),
        `${meta(id, cwd, source)}\n${request(tokens(amount, 0, 1))}`,
      );
    const report = await usageReport({ sessionsDirectory, project: root });
    assert.equal(report.sessions.length, 3);
    assert.equal(report.duplicateFiles, 1);
    assert.equal(report.excludedFiles, 2);
    assert.equal(report.groups.root.usage.total_tokens, 201);
    assert.equal(report.groups.spawned.usage.total_tokens, 31);
    assert.equal(report.groups.guardian.usage.total_tokens, 41);
    assert.equal(
      (
        await usageReport({
          sessionsDirectory,
          project: root,
          since: '2026-11-02',
        })
      ).sessions.length,
      0,
    );
    const cli = spawnSync(
      process.execPath,
      [
        'scripts/codex-usage.mjs',
        '--codex-home',
        directory,
        '--project',
        root,
        '--json',
      ],
      { cwd: root, encoding: 'utf8' },
    );
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(JSON.parse(cli.stdout).groups.root.sessions, 1);
    assert.doesNotMatch(cli.stdout, /PRIVATE/);
    const invalidDate = spawnSync(
      process.execPath,
      ['scripts/codex-usage.mjs', '--since', '2026-02-30'],
      { cwd: root, encoding: 'utf8' },
    );
    assert.equal(invalidDate.status, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
