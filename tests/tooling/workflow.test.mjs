import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { root, run } from '../../scripts/lib/process.mjs';

const env = { ...process.env };
delete env.PROMEBEL_DATABASE_CHANGES_APPROVED;
const execute = (script, args = []) =>
  spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
  });

test('captured process output stays available without streaming on success', async () => {
  const originalLog = console.log;
  const messages = [];
  console.log = (message) => messages.push(message);
  try {
    const result = await run(
      process.execPath,
      ['-e', 'console.log("verbose child output")'],
      { capture: true, label: 'quiet child' },
    );
    assert.equal(result.stdout, 'verbose child output\n');
    assert.equal(result.stderr, '');
    assert.match(messages.join('\n'), /^PASS: quiet child \([\d.]+s\)$/);
    assert.doesNotMatch(messages.join('\n'), /verbose child output/);
  } finally {
    console.log = originalLog;
  }
});

test('captured process output is printed when the child fails', async () => {
  const originalError = console.error;
  const originalWrite = process.stderr.write;
  const messages = [];
  console.error = (message) => messages.push(String(message));
  process.stderr.write = (chunk) => {
    messages.push(String(chunk));
    return true;
  };
  try {
    await assert.rejects(
      run(
        process.execPath,
        [
          '-e',
          'console.log("child stdout"); console.error("child stderr"); process.exit(2)',
        ],
        { capture: true, label: 'failing child' },
      ),
      /failed \(2\)/,
    );
    assert.match(messages.join('\n'), /FAIL: failing child/);
    assert.match(messages.join('\n'), /child stdout/);
    assert.match(messages.join('\n'), /child stderr/);
  } finally {
    console.error = originalError;
    process.stderr.write = originalWrite;
  }
});

test('Docker, deployment and database entry points belong to the Makefile', () => {
  const scripts = JSON.parse(
    readFileSync(join(root, 'package.json'), 'utf8'),
  ).scripts;
  assert.deepEqual(
    Object.keys(scripts).filter(
      (name) =>
        name.startsWith('docker:') ||
        name === 'verify:docker' ||
        name === 'deploy:ui' ||
        [
          'env:setup',
          'db:generate',
          'db:migrate',
          'db:deploy',
          'admin:create',
          'test:api',
          'test:e2e',
          'verify:local',
          'verify:api',
          'verify:db',
        ].includes(name),
    ),
    [],
  );

  const backendScripts = JSON.parse(
    readFileSync(join(root, 'apps/backend/package.json'), 'utf8'),
  ).scripts;
  assert.deepEqual(
    Object.keys(backendScripts).filter(
      (name) =>
        name.startsWith('db:') ||
        name === 'admin:create' ||
        name === 'test:api',
    ),
    [],
  );

  const makefile = readFileSync(join(root, 'Makefile'), 'utf8');
  assert.deepEqual(
    [...makefile.matchAll(/^([a-z][a-z-]*):/gm)].map((match) => match[1]),
    ['help', 'docker', 'deploy', 'db', 'verify'],
  );
});

test('database guard rejects an operation before spawning its child', () => {
  const directory = mkdtempSync(join(tmpdir(), 'promebel-guard-test-'));
  const marker = join(directory, 'child-started');
  const child = join(directory, 'child.mjs');
  writeFileSync(
    child,
    `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'started');`,
  );
  const args = ['Safe test child', '--', process.execPath, child];
  try {
    const denied = execute('scripts/with-database-approval.mjs', args);
    assert.equal(denied.status, 1);
    assert.match(denied.stderr, /Database approval required/);
    assert.equal(existsSync(marker), false);
    // Acknowledgement is tested only with a child that writes a local marker, not a database.
    const acknowledged = execute('scripts/with-database-approval.mjs', [
      ...args,
      '--allow-database-changes',
    ]);
    assert.equal(acknowledged.status, 0, acknowledged.stderr);
    assert.equal(readFileSync(marker, 'utf8'), 'started');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

for (const scope of ['api', 'db', 'full']) {
  test(`${scope} verifier refuses before PostgreSQL setup without approval`, () => {
    const result = spawnSync(
      'python3',
      ['scripts/verify-local.py', '--scope', scope],
      {
        cwd: root,
        env: { ...env, PG_BIN: '/nonexistent-unapproved-postgres' },
        encoding: 'utf8',
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Database approval required/);
    assert.doesNotMatch(result.stderr, /Install local PostgreSQL/);
    assert.equal(result.stdout, '');
  });
}

for (const script of [
  'scripts/verify-docker.mjs',
  'scripts/setup-env.mjs',
  'scripts/setup-docker.mjs',
]) {
  test(`${script} requires approval before setup`, () => {
    const result = execute(script);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Database approval required/);
  });
}

for (const action of ['up', 'down', 'admin', 'db-reset', 'seed']) {
  test(`Compose ${action} requires approval before Docker execution`, () => {
    const result = execute('scripts/compose.mjs', [action]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Database approval required/);
  });
}

test('Docker reset uses owner credentials in an isolated maintenance service', () => {
  const compose = readFileSync(join(root, 'compose.yaml'), 'utf8');
  const service = (name) => {
    const block = compose.match(
      new RegExp(
        `^  ${name}:\\n([\\s\\S]*?)(?=^  \\w[\\w-]*:|^\\S|$(?![\\s\\S]))`,
        'm',
      ),
    );
    assert.ok(block, `Missing ${name} service`);
    return block[1];
  };
  const reset = service('db-reset');
  assert.match(
    reset,
    /command: \['node', 'dist\/scripts\/database-reset.js'\]/,
  );
  assert.match(
    reset,
    /DATABASE_URL_FILE: \/run\/secrets\/migration_database_url/,
  );
  assert.match(reset, /secrets: \[migration_database_url\]/);
  assert.doesNotMatch(reset, /app_database_url|depends_on:/);
  for (const name of ['backend', 'demo-reset']) {
    assert.match(
      service(name),
      /secrets: \[app_database_url, session_secret\]/,
    );
    assert.doesNotMatch(service(name), /migration_database_url/);
  }
});

test('Docker reset invokes only its maintenance service without dependencies', () => {
  const directory = mkdtempSync(join(tmpdir(), 'promebel-reset-command-'));
  try {
    const docker = join(directory, 'docker');
    writeFileSync(docker, '#!/bin/sh\nprintf \'%s\\n\' "$@"\n');
    chmodSync(docker, 0o755);
    const result = spawnSync(
      process.execPath,
      ['scripts/compose.mjs', 'db-reset', '--allow-database-changes'],
      {
        cwd: root,
        env: { ...env, PATH: `${directory}:${env.PATH}` },
        encoding: 'utf8',
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n').slice(-5), [
      'run',
      '--build',
      '--rm',
      '--no-deps',
      'db-reset',
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('database maintenance covers the current Prisma table mappings', () => {
  const schema = readFileSync(
    join(root, 'apps/backend/prisma/schema.prisma'),
    'utf8',
  );
  const maintenance = readFileSync(
    join(root, 'apps/backend/src/scripts/database-maintenance.ts'),
    'utf8',
  );
  const expected = [...schema.matchAll(/model (\w+) \{([\s\S]*?)\n\}/g)].map(
    ([, model, body]) => [
      model,
      body.match(/@@map\("([^"]+)"\)/)?.[1] ?? model,
    ],
  );
  const actual = [...maintenance.matchAll(/^ {2}(\w+): '([^']+)',/gm)].map(
    ([, model, table]) => [model, table],
  );
  assert.deepEqual(actual, expected);
  assert.ok(!actual.some(([, table]) => table === '_prisma_migrations'));
});

test('UI deployment plans only frontend commands and preserves Compose overrides', () => {
  const result = execute('scripts/deploy-ui.mjs', ['--dry-run']);
  assert.equal(result.status, 0, result.stderr);
  const commands = result.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(commands.length, 2);
  assert.deepEqual(commands[0].slice(-2), ['build', 'frontend']);
  assert.deepEqual(commands[1].slice(-5), [
    'up',
    '-d',
    '--no-deps',
    '--wait',
    'frontend',
  ]);
  for (const command of commands) {
    assert.ok(command.includes('.docker/compose.env'));
    if (existsSync(join(root, 'compose.dbeaver.yaml')))
      assert.ok(command.includes('compose.dbeaver.yaml'));
    assert.ok(
      !command.includes('postgres') &&
        !command.includes('backend') &&
        !command.includes('migrate'),
    );
  }
  const noBuild = execute('scripts/deploy-ui.mjs', ['--dry-run', '--no-build']);
  assert.equal(noBuild.stdout.trim().split('\n').length, 1);
});

test('Compose rejects unsupported options even when approval is acknowledged', () => {
  const result = execute('scripts/compose.mjs', [
    'up',
    '--allow-database-changes',
    '--dry-run',
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no additional options/);
  assert.equal(result.stdout, '');
});

for (const mode of ['dev', 'prod']) {
  test(`Docker ${mode} switches only app services and preserves database overrides`, () => {
    const result = execute('scripts/docker-apps.mjs', [mode, '--dry-run']);
    assert.equal(result.status, 0, result.stderr);
    const commands = result.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(commands.length, 2);
    assert.deepEqual(commands[0].slice(-3), ['build', 'backend', 'frontend']);
    assert.deepEqual(commands[1].slice(-8), [
      'up',
      '-d',
      '--no-deps',
      '--wait',
      '--wait-timeout',
      '120',
      'backend',
      'frontend',
    ]);
    for (const command of commands) {
      assert.equal(command.includes('compose.watch.yaml'), mode === 'dev');
      assert.ok(command.includes('.docker/compose.env'));
      if (existsSync(join(root, 'compose.dbeaver.yaml')))
        assert.ok(command.includes('compose.dbeaver.yaml'));
      assert.ok(
        !command.includes('postgres') &&
          !command.includes('migrate') &&
          !command.includes('down'),
      );
    }
    const noBuild = execute('scripts/docker-apps.mjs', [
      mode,
      '--dry-run',
      '--no-build',
    ]);
    assert.equal(noBuild.status, 0, noBuild.stderr);
    assert.equal(noBuild.stdout.trim().split('\n').length, 1);
  });
}

test('Docker app startup refuses before build when PostgreSQL is not running', () => {
  const directory = mkdtempSync(join(tmpdir(), 'promebel-app-preflight-'));
  const calls = join(directory, 'calls.json');
  const fakeDocker = join(directory, 'docker');
  writeFileSync(
    fakeDocker,
    `#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)));\n`,
  );
  chmodSync(fakeDocker, 0o700);
  try {
    const result = spawnSync(
      process.execPath,
      ['scripts/docker-apps.mjs', 'dev'],
      {
        cwd: root,
        env: { ...env, PATH: `${directory}:${env.PATH}` },
        encoding: 'utf8',
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Нужен уже запущенный PostgreSQL/);
    assert.deepEqual(JSON.parse(readFileSync(calls, 'utf8')).slice(-5), [
      'ps',
      '--status',
      'running',
      '--services',
      'postgres',
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
