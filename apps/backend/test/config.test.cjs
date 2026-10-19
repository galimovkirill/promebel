const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { appConfig, secretValue } = require('../dist/config');

test('production cookies require HTTPS unless HTTP is explicitly allowed', () => {
  const original = { ...process.env };
  try {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
    delete process.env.DATABASE_URL_FILE;
    delete process.env.SESSION_SECRET_FILE;
    process.env.SESSION_SECRET = 'x'.repeat(64);
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_INSECURE_HTTP;
    process.env.APP_ORIGIN = 'http://localhost:8080';
    delete process.env.COOKIE_SECURE;
    assert.throws(appConfig, /Production requires HTTPS/);
    process.env.COOKIE_SECURE = 'false';
    assert.equal(appConfig().secureCookies, false);
    process.env.APP_ORIGIN = 'http://crm.example.com';
    assert.throws(appConfig, /Production requires HTTPS/);
    process.env.ALLOW_INSECURE_HTTP = 'true';
    assert.equal(appConfig().secureCookies, false);
    process.env.ALLOW_INSECURE_HTTP = 'invalid';
    assert.throws(appConfig, /ALLOW_INSECURE_HTTP must/);
    process.env.ALLOW_INSECURE_HTTP = 'false';
    process.env.APP_ORIGIN = 'https://crm.example.com';
    assert.throws(appConfig, /Production requires HTTPS/);
    process.env.COOKIE_SECURE = 'true';
    assert.equal(appConfig().secureCookies, true);
    process.env.COOKIE_SECURE = 'invalid';
    assert.throws(appConfig, /COOKIE_SECURE must/);
  } finally {
    process.env = original;
  }
});

test('file secrets tolerate a trailing newline and reject ambiguous configuration', () => {
  const directory = mkdtempSync(join(tmpdir(), 'promebel-secret-test-'));
  const original = { ...process.env };
  try {
    const path = join(directory, 'secret');
    writeFileSync(path, 'private-test-value\n');
    process.env.TEST_SECRET_FILE = path;
    delete process.env.TEST_SECRET;
    assert.equal(secretValue('TEST_SECRET'), 'private-test-value');
    process.env.TEST_SECRET = 'different-value';
    assert.throws(() => secretValue('TEST_SECRET'), /not both/);
  } finally {
    process.env = original;
    rmSync(directory, { recursive: true, force: true });
  }
});
