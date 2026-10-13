import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { root } from '../../scripts/lib/process.mjs';

test('backend watch replaces the server without ps or an orphan listening process', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'promebel-backend-watch-'));
  const bin = join(directory, 'bin');
  const source = join(directory, 'src');
  mkdirSync(bin);
  mkdirSync(source);
  // Match the slim Docker image: node is available, ps is not.
  symlinkSync(process.execPath, join(bin, 'node'));
  writeFileSync(
    join(directory, 'nest-cli.json'),
    JSON.stringify({ sourceRoot: 'src' }),
  );
  writeFileSync(
    join(directory, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'CommonJS',
        rootDir: 'src',
        outDir: 'dist',
        types: [],
      },
      include: ['src/**/*.ts'],
    }),
  );
  const entry = join(source, 'main.ts');
  const writeServer = (version) =>
    writeFileSync(
      entry,
      `declare function require(name: string): any;
const http = require('node:http');
const process = require('node:process');
const server = http.createServer((_req: any, res: any) => res.end('${version}'));
server.listen(0, '127.0.0.1', () => {
  console.log('WATCH_READY ' + JSON.stringify({ version: ${version}, port: server.address().port, pid: process.pid }));
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
`,
    );
  writeServer(1);
  const { scripts } = JSON.parse(
    readFileSync(join(root, 'apps/backend/package.json'), 'utf8'),
  );
  const [command, ...args] = scripts.dev.split(' ');
  assert.equal(command, 'nest');
  const watcher = spawn(
    process.execPath,
    [join(root, 'apps/backend/node_modules/@nestjs/cli/bin/nest.js'), ...args],
    { cwd: directory, env: { ...process.env, PATH: bin } },
  );
  const exited = once(watcher, 'exit');
  let output = '';
  watcher.stdout.on('data', (data) => (output += data.toString()));
  watcher.stderr.on('data', (data) => (output += data.toString()));
  const ready = async (version) => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      for (const match of output.matchAll(/WATCH_READY (\{[^\n]+\})/g)) {
        const server = JSON.parse(match[1]);
        if (server.version === version) return server;
      }
      assert.equal(watcher.exitCode, null, output);
      await delay(50);
    }
    assert.fail(`Server version ${version} did not start:\n${output}`);
  };
  try {
    const first = await ready(1);
    assert.equal(
      await fetch(`http://127.0.0.1:${first.port}`).then((r) => r.text()),
      '1',
    );
    writeServer(2);
    const second = await ready(2);
    assert.notEqual(second.pid, first.pid);
    assert.equal(
      await fetch(`http://127.0.0.1:${second.port}`).then((r) => r.text()),
      '2',
    );
    assert.throws(() => process.kill(first.pid, 0), { code: 'ESRCH' });
    if (first.port !== second.port)
      await assert.rejects(fetch(`http://127.0.0.1:${first.port}`));
  } finally {
    watcher.kill('SIGTERM');
    const timeout = setTimeout(() => watcher.kill('SIGKILL'), 5000);
    try {
      await exited;
    } finally {
      clearTimeout(timeout);
      rmSync(directory, { recursive: true, force: true });
    }
  }
});
