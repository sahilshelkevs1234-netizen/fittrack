import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { checkDatabase, readDatabaseConfig } from '../src/config/db.js';
import { loadEnvironment } from '../src/config/serverConfig.js';
import { applySchema, applySessionsMigration, createDatabase } from '../database/tasks.js';
import { hashToken } from '../src/utils/crypto.js';
import { testDatabaseConfig } from './testDatabase.js';

function extractCookieValue(setCookieHeader, cookieName) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  const line = cookies.find(item => item.startsWith(`${cookieName}=`));
  if (!line) return null;
  const pair = line.split(';')[0];
  return pair.slice(cookieName.length + 1);
}

test('Authentication and sessions MySQL integration', async t => {
  const env = loadEnvironment();
  const dbConfig = testDatabaseConfig(readDatabaseConfig(env), env.DB_TEST_NAME || 'fittrack_test_db');
  await createDatabase(dbConfig);
  const pool = mysql.createPool(dbConfig);

  const createdEmails = [];
  const cookieName = 'fittrack_session';
  const authConfig = readAuthConfig({
    NODE_ENV: 'test',
    SESSION_TTL_HOURS: '24',
    SESSION_COOKIE_NAME: cookieName,
    COOKIE_SECURE: 'false',
    FRONTEND_ORIGIN: 'http://localhost:5173',
    BCRYPT_ROUNDS: '4'
  });

  const makeTestEmail = () => {
    const email = `auth-test-${randomUUID()}@example.com`;
    createdEmails.push(email);
    return email;
  };

  try {
    await checkDatabase(pool);
    await applySchema(pool);
    await applySessionsMigration(pool);

    const app = createApp({
      pool,
      authConfig,
      loginRateLimit: { limit: 100, windowMs: 60_000 }
    });

    await t.test('sessions table exists with expected columns and cascade FK', async () => {
      const [cols] = await pool.execute(
        'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
        [dbConfig.database, 'sessions']
      );
      const colNames = cols.map(c => c.name);
      for (const expected of ['id', 'user_id', 'token_hash', 'csrf_token_hash', 'expires_at', 'created_at', 'last_used_at']) {
        assert.ok(colNames.includes(expected), `missing column ${expected}`);
      }

      const [fks] = await pool.execute(
        "SELECT DELETE_RULE AS deleteRule FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_NAME = 'fk_sessions_user'",
        [dbConfig.database]
      );
      assert.equal(fks[0]?.deleteRule, 'CASCADE');
    });

    await t.test('register creates account with bcrypt hash, hides password_hash, ignores privileged fields', async () => {
      const email = makeTestEmail();
      const rawPassword = 'StrongPassword123!';

      const response = await request(app)
        .post('/api/auth/register')
        .send({
          id: 999999,
          role: 'admin',
          name: '  Alice Learner  ',
          email: `  ${email.toUpperCase()}  `,
          password: rawPassword
        });

      assert.equal(response.status, 201);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.user.name, 'Alice Learner');
      assert.equal(response.body.data.user.email, email);
      assert.notEqual(response.body.data.user.id, 999999);
      assert.equal('password_hash' in response.body.data.user, false);
      assert.equal('password' in response.body.data.user, false);
      assert.equal('role' in response.body.data.user, false);

      const [rows] = await pool.execute(
        'SELECT id, email, password_hash FROM users WHERE email = ? LIMIT 1',
        [email]
      );
      assert.equal(rows.length, 1);
      assert.notEqual(rows[0].password_hash, rawPassword);
      assert.equal(await bcrypt.compare(rawPassword, rows[0].password_hash), true);

      const duplicate = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Alice Clone', email, password: rawPassword });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.body.success, false);
    });

    await t.test('login returns generic 401 for wrong password and unknown email', async () => {
      const email = makeTestEmail();
      await request(app)
        .post('/api/auth/register')
        .send({ name: 'Bob', email, password: 'ValidPassword1!' });

      const wrongPass = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'WrongPassword1!' });
      const unknownEmail = await request(app)
        .post('/api/auth/login')
        .send({ email: `unknown-${randomUUID()}@example.com`, password: 'ValidPassword1!' });

      assert.equal(wrongPass.status, 401);
      assert.equal(unknownEmail.status, 401);
      assert.deepEqual(wrongPass.body, unknownEmail.body);
    });

    await t.test('full register -> login -> me -> csrf -> logout lifecycle', async () => {
      const email = makeTestEmail();
      const password = 'LifecyclePassword1!';

      const reg = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Charlie', email, password });
      assert.equal(reg.status, 201);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: email.toUpperCase(), password });
      assert.equal(login.status, 200);
      assert.equal(login.body.success, true);
      assert.equal('sessionToken' in login.body.data, false);
      assert.equal('token' in login.body.data, false);
      assert.equal('password_hash' in login.body.data.user, false);

      const setCookie = login.headers['set-cookie'];
      const cookieLine = setCookie.find(item => item.startsWith(`${cookieName}=`));
      assert.ok(cookieLine);
      assert.match(cookieLine, /HttpOnly/i);
      assert.match(cookieLine, /SameSite=Lax/i);
      assert.match(cookieLine, /Path=\//i);
      assert.match(cookieLine, /Max-Age=86400/i);

      const rawToken = extractCookieValue(setCookie, cookieName);
      assert.ok(rawToken);
      assert.equal(JSON.stringify(login.body).includes(rawToken), false);

      const [sessionRows] = await pool.execute(
        'SELECT id, user_id, token_hash, csrf_token_hash FROM sessions WHERE token_hash = ? LIMIT 1',
        [hashToken(rawToken)]
      );
      assert.equal(sessionRows.length, 1);
      assert.equal(sessionRows[0].user_id, reg.body.data.user.id);
      assert.notEqual(sessionRows[0].token_hash, rawToken);
      assert.equal(sessionRows[0].csrf_token_hash, hashToken(login.body.data.csrfToken));

      const cookieHeader = `${cookieName}=${rawToken}`;

      const meOk = await request(app).get('/api/auth/me').set('Cookie', cookieHeader);
      assert.equal(meOk.status, 200);
      assert.equal(meOk.body.data.user.email, email);
      assert.equal('password_hash' in meOk.body.data.user, false);

      const meInvalid = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `${cookieName}=invalid-random-token`);
      assert.equal(meInvalid.status, 401);

      const csrfRes = await request(app).get('/api/auth/csrf').set('Cookie', cookieHeader);
      assert.equal(csrfRes.status, 200);
      const freshCsrf = csrfRes.body.data.csrfToken;
      assert.ok(freshCsrf);

      const logoutNoCsrf = await request(app).post('/api/auth/logout').set('Cookie', cookieHeader);
      assert.equal(logoutNoCsrf.status, 403);

      const logoutBadCsrf = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', cookieHeader)
        .set('X-CSRF-Token', 'bad-csrf-token');
      assert.equal(logoutBadCsrf.status, 403);

      const logoutOk = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', cookieHeader)
        .set('Origin', 'http://localhost:5173')
        .set('X-CSRF-Token', freshCsrf);
      assert.equal(logoutOk.status, 200);
      assert.equal(logoutOk.body.success, true);

      const [afterLogoutRows] = await pool.execute(
        'SELECT id FROM sessions WHERE id = ?',
        [sessionRows[0].id]
      );
      assert.equal(afterLogoutRows.length, 0);

      const meAfterLogout = await request(app).get('/api/auth/me').set('Cookie', cookieHeader);
      assert.equal(meAfterLogout.status, 401);
    });

    await t.test('expired session is rejected with 401', async () => {
      const email = makeTestEmail();
      await request(app)
        .post('/api/auth/register')
        .send({ name: 'Dana', email, password: 'ValidPassword1!' });
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'ValidPassword1!' });
      const rawToken = extractCookieValue(login.headers['set-cookie'], cookieName);

      await pool.execute(
        'UPDATE sessions SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE) WHERE token_hash = ?',
        [hashToken(rawToken)]
      );

      const meExpired = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `${cookieName}=${rawToken}`);
      assert.equal(meExpired.status, 401);
    });

    await t.test('deleting a user cascades to their sessions', async () => {
      const email = makeTestEmail();
      const reg = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Eve', email, password: 'ValidPassword1!' });
      const userId = reg.body.data.user.id;

      await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'ValidPassword1!' });

      const [before] = await pool.execute('SELECT COUNT(*) AS total FROM sessions WHERE user_id = ?', [userId]);
      assert.equal(Number(before[0].total), 1);

      await pool.execute('DELETE FROM users WHERE id = ?', [userId]);

      const [after] = await pool.execute('SELECT COUNT(*) AS total FROM sessions WHERE user_id = ?', [userId]);
      assert.equal(Number(after[0].total), 0);
    });

    await t.test('production cookie includes Secure attribute', async () => {
      const prodApp = createApp({
        pool,
        authConfig: readAuthConfig({
          NODE_ENV: 'production',
          FRONTEND_ORIGIN: 'https://fittrack.example',
          BCRYPT_ROUNDS: '4'
        }),
        loginRateLimit: { limit: 100, windowMs: 60_000 }
      });

      const email = makeTestEmail();
      const password = 'ProdPassword1!';
      await request(prodApp).post('/api/auth/register').send({ name: 'Frank', email, password });
      const login = await request(prodApp).post('/api/auth/login').send({ email, password });
      assert.equal(login.status, 200);
      const cookieLine = login.headers['set-cookie'].find(item => item.startsWith('fittrack_session='));
      assert.match(cookieLine, /Secure/i);
      assert.match(cookieLine, /HttpOnly/i);
      assert.match(cookieLine, /SameSite=Lax/i);
    });
  } finally {
    if (createdEmails.length > 0) {
      const placeholders = createdEmails.map(() => '?').join(', ');
      await pool.execute(`DELETE FROM users WHERE email IN (${placeholders})`, createdEmails);
    }
    await pool.end();
  }
});
