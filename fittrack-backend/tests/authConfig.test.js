import test from 'node:test';
import assert from 'node:assert/strict';
import { readAuthConfig } from '../src/config/authConfig.js';
import { sessionCookieOptions } from '../src/utils/cookies.js';

test('auth settings use safe defaults in development', () => {
  const config = readAuthConfig({});
  assert.deepEqual(config, {
    nodeEnv: 'development',
    sessionTtlHours: 24,
    sessionTtlMs: 24 * 60 * 60 * 1000,
    cookieName: 'fittrack_session',
    cookieSecure: false,
    cookieSameSite: 'lax',
    frontendOrigin: 'http://localhost:5173',
    bcryptRounds: 12
  });
});

test('auth settings default to secure cookies in production', () => {
  const config = readAuthConfig({ NODE_ENV: 'production' });
  assert.equal(config.cookieSecure, true);
});

test('auth settings parse valid overrides and normalize origin', () => {
  const config = readAuthConfig({
    SESSION_TTL_HOURS: '12',
    SESSION_COOKIE_NAME: 'custom_session',
    COOKIE_SECURE: 'true',
    FRONTEND_ORIGIN: 'https://fittrack.example/app',
    BCRYPT_ROUNDS: '10'
  });
  assert.equal(config.sessionTtlHours, 12);
  assert.equal(config.sessionTtlMs, 12 * 60 * 60 * 1000);
  assert.equal(config.cookieName, 'custom_session');
  assert.equal(config.cookieSecure, true);
  assert.equal(config.frontendOrigin, 'https://fittrack.example');
  assert.equal(config.bcryptRounds, 10);

  const corsFallback = readAuthConfig({
    CORS_ORIGIN: 'https://fittrackwebsite-seven.vercel.app/'
  });
  assert.equal(corsFallback.frontendOrigin, 'https://fittrackwebsite-seven.vercel.app');
});

test('auth settings reject invalid values', () => {
  for (const env of [
    { SESSION_TTL_HOURS: '0' },
    { SESSION_TTL_HOURS: 'abc' },
    { SESSION_TTL_HOURS: '721' },
    { SESSION_COOKIE_NAME: 'bad name;' },
    { COOKIE_SECURE: 'yes' },
    { COOKIE_SAME_SITE: 'invalid' },
    { COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'false' },
    { FRONTEND_ORIGIN: 'not-a-url' },
    { FRONTEND_ORIGIN: '*' },
    { FRONTEND_ORIGIN: 'ftp://example.com' },
    { BCRYPT_ROUNDS: '3' },
    { BCRYPT_ROUNDS: '16' }
  ]) {
    assert.throws(() => readAuthConfig(env));
  }
});

test('session cookie options match security requirements', () => {
  const devConfig = readAuthConfig({ SESSION_TTL_HOURS: '6', COOKIE_SECURE: 'false' });
  assert.deepEqual(sessionCookieOptions(devConfig), {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 6 * 60 * 60 * 1000
  });

  const prodConfig = readAuthConfig({ NODE_ENV: 'production' });
  assert.deepEqual(sessionCookieOptions(prodConfig, { clear: true }), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/'
  });

  const crossSiteConfig = readAuthConfig({ NODE_ENV: 'production', COOKIE_SAME_SITE: 'none' });
  assert.deepEqual(sessionCookieOptions(crossSiteConfig, { clear: true }), {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/'
  });
});
