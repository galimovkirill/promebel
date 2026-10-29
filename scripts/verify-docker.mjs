import {
  approvedEnvironment,
  requireDatabaseApproval,
} from './lib/database-approval.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

requireDatabaseApproval(
  'Docker verification creates a disposable PostgreSQL volume, applies migrations, writes users/orders/sessions, and removes the volume afterwards.',
);
const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = mkdtempSync(resolve(tmpdir(), 'promebel-docker-'));
const project = `promebel-check-${randomBytes(5).toString('hex')}`;
const port = await new Promise((resolvePort, reject) => {
  const server = createServer();
  server.on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    server.close(() => resolvePort(address.port));
  });
});
const origin = `http://127.0.0.1:${port}`;
const password = randomBytes(24).toString('hex');
const email = 'docker-admin@example.test';
const environment = {
  ...approvedEnvironment(),
  DOCKER_SECRETS_DIR: resolve(temporary, 'secrets'),
  WEB_PORT: String(port),
  BIND_ADDRESS: '127.0.0.1',
  APP_ORIGIN: origin,
  COOKIE_SECURE: 'false',
  PUBLIC_SCHEME: 'http',
  TRUST_PROXY: '1',
  ADMIN_EMAIL: email,
  ADMIN_FIRST_NAME: 'Тестовый',
  ADMIN_LAST_NAME: 'Администратор',
  ADMIN_PASSWORD: password,
};
const composeArgs = [
  'compose',
  '-p',
  project,
  '--env-file',
  resolve(temporary, 'compose.env'),
];

function run(command, args, { capture = false, env = environment } = {}) {
  return new Promise((resolveCommand, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      env,
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    });
    let output = '';
    if (capture) {
      child.stdout.on('data', (chunk) => {
        output += chunk;
      });
      child.stderr.on('data', (chunk) => {
        output += chunk;
      });
    }
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0
        ? resolveCommand(output.trim())
        : reject(
            new Error(
              `${command} exited with status ${code}${capture ? `: ${output}` : ''}`,
            ),
          ),
    );
  });
}
const compose = (args, options) =>
  run('docker', [...composeArgs, ...args], options);
const jar = new Map();
async function request(path, options = {}) {
  const response = await fetch(origin + path, {
    ...options,
    headers: {
      Cookie: [...jar.values()].join('; '),
      Origin: environment.APP_ORIGIN,
      ...options.headers,
    },
    signal: AbortSignal.timeout(10000),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0];
    jar.set(pair.split('=')[0], pair);
  }
  return response;
}

let success = false;
try {
  await run(process.execPath, ['scripts/setup-docker.mjs', temporary]);
  await compose(['config', '--quiet']);
  console.log('Building and starting an isolated Docker stack.');
  await compose(['up', '--build', '-d', '--wait', '--wait-timeout', '180']);
  await compose([
    'run',
    '--rm',
    '-T',
    '--no-deps',
    '-e',
    'ADMIN_EMAIL',
    '-e',
    'ADMIN_FIRST_NAME',
    'ADMIN_LAST_NAME',
    '-e',
    'ADMIN_PASSWORD',
    'admin',
  ]);

  console.log('Checking health, proxy routing, static assets and sessions.');
  const health = await request('/api/v1/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });
  assert.equal((await request('/api/docs')).status, 404);
  assert.equal((await request('/api/v1/users')).status, 401);
  const html = await request('/users');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('cache-control'), /no-cache/);
  const asset = (await html.text()).match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.match(
    (await request(asset)).headers.get('cache-control'),
    /immutable/,
  );
  assert.equal((await request('/assets/missing-file.js')).status, 404);
  const { csrfToken } = await (await request('/api/v1/auth/csrf')).json();
  const login = await request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(login.status, 200);
  assert.ok(
    login.headers.getSetCookie().some((cookie) => cookie.includes('HttpOnly')),
  );
  assert.equal((await request('/api/v1/auth/me')).status, 200);

  console.log(
    'Checking non-root execution, read-only filesystems and database permissions.',
  );
  assert.equal(
    await compose(['exec', '-T', 'backend', 'node', '-p', 'process.getuid()'], {
      capture: true,
    }),
    '1000',
  );
  assert.equal(
    await compose(['exec', '-T', 'frontend', 'id', '-u'], { capture: true }),
    '101',
  );
  for (const service of ['backend', 'frontend']) {
    const id = await compose(['ps', '-q', service], { capture: true });
    assert.equal(
      await run(
        'docker',
        ['inspect', '--format', '{{.HostConfig.ReadonlyRootfs}}', id],
        { capture: true },
      ),
      'true',
    );
  }
  for (const service of ['postgres', 'backend']) {
    const id = await compose(['ps', '-q', service], { capture: true });
    assert.equal(
      await run(
        'docker',
        ['inspect', '--format', '{{json .HostConfig.PortBindings}}', id],
        { capture: true },
      ),
      '{}',
    );
  }
  await compose([
    'exec',
    '-T',
    'backend',
    'node',
    '-e',
    `
    const assert = require('node:assert/strict');
    const fs = require('node:fs');
    assert.equal(fs.existsSync('/app/node_modules/prisma'), false);
    const { Pool } = require('pg');
    const { databaseUrl } = require('./dist/config');
    const pool = new Pool({ connectionString: databaseUrl() });
    (async () => {
      try {
        const { rows: [row] } = await pool.query(
          "SELECT current_user AS name, has_schema_privilege(current_user, 'public', 'CREATE') AS ddl, has_table_privilege(current_user, 'public._prisma_migrations', 'SELECT') AS migrations"
        );
        assert.equal(row.name, 'promebel_app');
        assert.equal(row.ddl, false);
        assert.equal(row.migrations, false);
        await assert.rejects(pool.query('CREATE TABLE public.forbidden (id int)'), { code: '42501' });
      } finally { await pool.end(); }
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `,
  ]);

  console.log(
    'Recreating containers to check migration idempotence and persistent login/data.',
  );
  await compose(['down']);
  await compose(['up', '--no-build', '-d', '--wait', '--wait-timeout', '180']);
  for (let attempt = 0; attempt < 10; attempt++) {
    if ((await request('/api/v1/health')).ok) break;
    await setTimeout(500);
  }
  const persisted = await request('/api/v1/auth/me');
  assert.equal(persisted.status, 200);
  assert.equal((await persisted.json()).email, email);

  if (!process.argv.includes('--api-only')) {
    const channel =
      process.env.PLAYWRIGHT_CHANNEL ??
      (existsSync('/Applications/Google Chrome.app') ? 'chrome' : '');
    console.log(
      'Testing admin/designer workflows against the containerized production frontend.',
    );
    await run('make', ['verify', 'SCOPE=e2e'], {
      env: {
        ...environment,
        E2E_BASE_URL: origin,
        E2E_ADMIN_EMAIL: email,
        E2E_ADMIN_PASSWORD: password,
        PLAYWRIGHT_CHANNEL: channel,
      },
    });
  }

  console.log(
    'Checking Secure cookies with the HTTPS reverse-proxy configuration.',
  );
  environment.APP_ORIGIN = 'https://crm.example.test';
  environment.PUBLIC_SCHEME = 'https';
  environment.COOKIE_SECURE = 'true';
  environment.TRUST_PROXY = '2';
  await compose([
    'up',
    '--no-build',
    '-d',
    '--wait',
    '--wait-timeout',
    '180',
    'backend',
    'frontend',
  ]);
  jar.clear();
  // This models the private HTTP hop after TLS termination. Browser TLS itself
  // belongs to the external proxy; the CRM must issue Secure cookies on this hop.
  const csrfResponse = await request('/api/v1/auth/csrf', {
    headers: { 'X-Forwarded-Proto': 'http' },
  });
  assert.ok(
    csrfResponse.headers
      .getSetCookie()
      .some((cookie) => cookie.includes('; Secure')),
  );
  const secureToken = (await csrfResponse.json()).csrfToken;
  const secureLogin = await request('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': secureToken,
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(secureLogin.status, 200);
  assert.ok(
    secureLogin.headers
      .getSetCookie()
      .some((cookie) => cookie.includes('; Secure')),
  );
  assert.equal((await request('/api/v1/auth/me')).status, 200);
  success = true;
} finally {
  if (!success)
    await compose(['logs', '--no-color', '--tail', '60']).catch(() => {});
  await compose(['down', '--volumes', '--remove-orphans']);
  rmSync(temporary, { recursive: true, force: true });
}
console.log(
  'Docker verification passed; temporary containers, secrets and database volume removed.',
);
