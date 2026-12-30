import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { createCsrfMiddleware } from '../src/middleware/csrfMiddleware.js';
import { parseCookies } from '../src/utils/cookies.js';
import { generateToken, hashToken, safeEqualHex } from '../src/utils/crypto.js';

const testAuthConfig = readAuthConfig({
  NODE_ENV: 'test',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  COOKIE_SECURE: 'false',
  SESSION_COOKIE_NAME: 'fittrack_session',
  SESSION_TTL_HOURS: '24',
  BCRYPT_ROUNDS: '4'
});

const unusedPool = {
  async execute() {
    throw new Error('Database should not be called in this offline test');
  }
};

test('crypto token helpers generate random tokens and compare hashes safely', () => {
  const first = generateToken();
  const second = generateToken();
  assert.notEqual(first, second);
  assert.equal(hashToken(first).length, 64);
  assert.equal(safeEqualHex(hashToken(first), hashToken(first)), true);
  assert.equal(safeEqualHex(hashToken(first), hashToken(second)), false);
  assert.equal(safeEqualHex('short', hashToken(first)), false);
  assert.equal(safeEqualHex('zzzz', 'zzzz'), false);
});

test('parseCookies decodes values and ignores malformed parts', () => {
  assert.deepEqual(parseCookies('a=1; fittrack_session=tok%20en; invalid'), {
    a: '1',
    fittrack_session: 'tok en'
  });
  assert.deepEqual(parseCookies(''), {});
});

test('allowed Origin receives credentialed CORS headers and security headers', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5173');

  assert.equal(response.status, 200);
  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(response.headers['access-control-allow-credentials'], 'true');
  assert.equal(response.headers['vary'], 'Origin');
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
});

test('unapproved Origin is rejected with 403 and no allow header', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'https://evil.example');

  assert.equal(response.status, 403);
  assert.equal(response.headers['access-control-allow-origin'], undefined);
  assert.equal(response.body.success, false);
});

test('OPTIONS preflight works with credentials for allowed Origin and rejects unapproved', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });

  const allowed = await request(app)
    .options('/api/auth/logout')
    .set('Origin', 'http://localhost:5173')
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'Content-Type, X-CSRF-Token');

  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(allowed.headers['access-control-allow-credentials'], 'true');
  assert.match(allowed.headers['access-control-allow-methods'], /POST/);
  assert.match(allowed.headers['access-control-allow-headers'], /X-CSRF-Token/);

  const blocked = await request(app)
    .options('/api/auth/logout')
    .set('Origin', 'https://evil.example')
    .set('Access-Control-Request-Method', 'POST');

  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers['access-control-allow-origin'], undefined);
});

test('registration validation rejects invalid email, missing fields and invalid passwords', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });

  const invalidEmail = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email: 'not-an-email', password: 'StrongPassword1!' });
  assert.equal(invalidEmail.status, 400);
  assert.equal(invalidEmail.body.success, false);

  const missingFields = await request(app).post('/api/auth/register').send({});
  assert.equal(missingFields.status, 400);
  assert.equal(missingFields.body.success, false);

  const shortPassword = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email: 'user@example.com', password: 'short' });
  assert.equal(shortPassword.status, 400);
  assert.equal(shortPassword.body.success, false);

  const longPassword = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email: 'user@example.com', password: 'a'.repeat(73) });
  assert.equal(longPassword.status, 400);
  assert.equal(longPassword.body.success, false);
});

test('missing auth cookie returns 401 and ignores tokens in body or query', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });

  const missing = await request(app).get('/api/auth/me');
  assert.equal(missing.status, 401);

  const queryToken = await request(app).get('/api/auth/me?session=fake-token&token=fake-token');
  assert.equal(queryToken.status, 401);

  const bodyToken = await request(app)
    .post('/api/auth/logout')
    .send({ sessionId: 'fake-token', token: 'fake-token' });
  assert.equal(bodyToken.status, 401);
});

test('CSRF middleware validates X-CSRF-Token and Origin', async () => {
  const validToken = generateToken();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { csrfTokenHash: hashToken(validToken) };
    next();
  });
  app.post('/protected', createCsrfMiddleware({ frontendOrigin: 'http://localhost:5173' }), (_req, res) => {
    res.status(200).json({ success: true });
  });

  const missing = await request(app).post('/protected');
  assert.equal(missing.status, 403);

  const invalid = await request(app).post('/protected').set('X-CSRF-Token', 'wrong-token');
  assert.equal(invalid.status, 403);

  const badOrigin = await request(app)
    .post('/protected')
    .set('Origin', 'https://evil.example')
    .set('X-CSRF-Token', validToken);
  assert.equal(badOrigin.status, 403);

  const ok = await request(app)
    .post('/protected')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', validToken);
  assert.equal(ok.status, 200);
});

test('login endpoint applies rate limiting', async () => {
  const app = createApp({
    pool: {
      async execute() {
        return [[]];
      }
    },
    authConfig: testAuthConfig,
    loginRateLimit: { limit: 2, windowMs: 60_000 }
  });

  const first = await request(app)
    .post('/api/auth/login')
    .send({ email: 'nobody@example.com', password: 'WrongPassword1!' });
  assert.equal(first.status, 401);

  const second = await request(app)
    .post('/api/auth/login')
    .send({ email: 'nobody@example.com', password: 'WrongPassword1!' });
  assert.equal(second.status, 401);

  const limited = await request(app)
    .post('/api/auth/login')
    .send({ email: 'nobody@example.com', password: 'WrongPassword1!' });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.success, false);
});
