import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { config } from 'dotenv';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

export function secretValue(name: string): string | undefined {
  const value = process.env[name];
  const path = process.env[`${name}_FILE`];
  if (value && path) {
    throw new Error(`Set either ${name} or ${name}_FILE, not both.`);
  }
  return path ? readFileSync(path, 'utf8').trim() : value;
}

export function databaseUrl(): string {
  const url = secretValue('DATABASE_URL');
  if (!url || !/^postgres(ql)?:\/\//.test(url)) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }
  return url;
}

export function appConfig() {
  const secret = secretValue('SESSION_SECRET');
  if (!secret || secret.length < 32 || secret.startsWith('replace-with-')) {
    throw new Error(
      'Set SESSION_SECRET to a random value of at least 32 characters.',
    );
  }
  const origin = new URL(process.env.APP_ORIGIN ?? 'http://localhost:5173');
  if (
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash ||
    origin.username ||
    origin.password
  ) {
    throw new Error(
      'APP_ORIGIN must contain only the application scheme, host and port.',
    );
  }
  const production = process.env.NODE_ENV === 'production';
  const cookieSecure = process.env.COOKIE_SECURE;
  if (cookieSecure && !['true', 'false'].includes(cookieSecure)) {
    throw new Error('COOKIE_SECURE must be true or false.');
  }
  const insecureHttp = process.env.ALLOW_INSECURE_HTTP;
  if (insecureHttp && !['true', 'false'].includes(insecureHttp)) {
    throw new Error('ALLOW_INSECURE_HTTP must be true or false.');
  }
  const allowInsecureHttp = insecureHttp === 'true';
  const secureCookies = cookieSecure ? cookieSecure === 'true' : production;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(
    origin.hostname,
  );
  if (production && (!secureCookies || origin.protocol !== 'https:')) {
    const explicitHttp =
      cookieSecure === 'false' &&
      origin.protocol === 'http:' &&
      (loopback || allowInsecureHttp);
    if (!explicitHttp) {
      throw new Error(
        'Production requires HTTPS and secure cookies. HTTP requires COOKIE_SECURE=false and either a loopback APP_ORIGIN or ALLOW_INSECURE_HTTP=true.',
      );
    }
  }
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  const trustProxy = Number(process.env.TRUST_PROXY ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5) {
    throw new Error(
      'TRUST_PROXY must be a trusted proxy count between 0 and 5.',
    );
  }
  return {
    databaseUrl: databaseUrl(),
    secret,
    origin: origin.origin,
    production,
    secureCookies,
    host: process.env.HOST ?? '127.0.0.1',
    port,
    trustProxy,
  };
}
