import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { checkDatabase, readDatabaseConfig } from '../src/config/db.js';
import { loadEnvironment } from '../src/config/serverConfig.js';
import { applySchema, applySessionsMigration, createDatabase } from '../database/tasks.js';
import { testDatabaseConfig } from './testDatabase.js';

const ORIGIN = 'http://localhost:5173';
const COOKIE_NAME = 'fittrack_session';

function extractCookie(setCookieHeader) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  const line = cookies.find(item => item.startsWith(`${COOKIE_NAME}=`));
  return line ? line.split(';')[0] : null;
}

async function registerAndLogin(app, createdEmails, name) {
  const email = `p6-test-${randomUUID()}@example.com`;
  const password = 'ValidPassword123!';
  createdEmails.push(email);

  const reg = await request(app).post('/api/auth/register').send({ name, email, password });
  assert.equal(reg.status, 201);

  const login = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(login.status, 200);

  return {
    userId: reg.body.data.user.id,
    cookie: extractCookie(login.headers['set-cookie']),
    csrfToken: login.body.data.csrfToken
  };
}

test('Water tracking MySQL integration', async () => {
  const env = loadEnvironment();
  const dbConfig = testDatabaseConfig(readDatabaseConfig(env), env.DB_TEST_NAME || 'fittrack_test_db');
  await createDatabase(dbConfig);
  const pool = mysql.createPool(dbConfig);
  const createdEmails = [];

  try {
    await checkDatabase(pool);
    await applySchema(pool);
    await applySessionsMigration(pool);

    const app = createApp({
      pool,
      authConfig: readAuthConfig({
        NODE_ENV: 'test',
        SESSION_TTL_HOURS: '24',
        SESSION_COOKIE_NAME: COOKIE_NAME,
        COOKIE_SECURE: 'false',
        FRONTEND_ORIGIN: ORIGIN,
        BCRYPT_ROUNDS: '4'
      }),
      loginRateLimit: { limit: 100, windowMs: 60_000 }
    });

    const userA = await registerAndLogin(app, createdEmails, 'Water User A');
    const userB = await registerAndLogin(app, createdEmails, 'Water User B');

    // CSRF required on mutations.
    const noCsrf = await request(app)
      .post('/api/water-logs')
      .set('Cookie', userA.cookie)
      .send({ amount_ml: 250, log_date: '2026-01-15' });
    assert.equal(noCsrf.status, 403);

    // Create entries for two different dates; client-supplied user_id is ignored.
    const entry1 = await request(app)
      .post('/api/water-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ user_id: userB.userId, amount_ml: 250, log_date: '2026-01-15' });
    assert.equal(entry1.status, 201);
    assert.equal(entry1.body.data.log.amount_ml, 250);
    assert.equal(entry1.body.data.log.log_date, '2026-01-15');
    const entry1Id = entry1.body.data.log.id;

    const entry2 = await request(app)
      .post('/api/water-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 500, log_date: '2026-01-15' });
    assert.equal(entry2.status, 201);

    const otherDay = await request(app)
      .post('/api/water-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 300, log_date: '2026-01-16' });
    assert.equal(otherDay.status, 201);

    // Daily filter and totals.
    const dayList = await request(app)
      .get('/api/water-logs?date=2026-01-15')
      .set('Cookie', userA.cookie);
    assert.equal(dayList.status, 200);
    assert.equal(dayList.body.data.logs.length, 2);
    assert.deepEqual(dayList.body.data.summary, { total_ml: 750, entry_count: 2 });

    // Update entry1 and verify updated daily summary.
    const updated = await request(app)
      .put(`/api/water-logs/${entry1Id}`)
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 400, log_date: '2026-01-15' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.log.amount_ml, 400);

    const afterUpdate = await request(app)
      .get('/api/water-logs?date=2026-01-15')
      .set('Cookie', userA.cookie);
    assert.deepEqual(afterUpdate.body.data.summary, { total_ml: 900, entry_count: 2 });

    // Ownership isolation.
    const userBList = await request(app)
      .get('/api/water-logs?date=2026-01-15')
      .set('Cookie', userB.cookie);
    assert.equal(userBList.status, 200);
    assert.equal(userBList.body.data.logs.length, 0);
    assert.deepEqual(userBList.body.data.summary, { total_ml: 0, entry_count: 0 });

    const crossUpdate = await request(app)
      .put(`/api/water-logs/${entry1Id}`)
      .set('Cookie', userB.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userB.csrfToken)
      .send({ amount_ml: 100, log_date: '2026-01-15' });
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await request(app)
      .delete(`/api/water-logs/${entry1Id}`)
      .set('Cookie', userB.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userB.csrfToken);
    assert.equal(crossDelete.status, 404);

    // Non-existent ID.
    const missingUpdate = await request(app)
      .put('/api/water-logs/99999999')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 100, log_date: '2026-01-15' });
    assert.equal(missingUpdate.status, 404);

    // Owner deletes entry1; repeat delete returns 404.
    const deleted = await request(app)
      .delete(`/api/water-logs/${entry1Id}`)
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken);
    assert.equal(deleted.status, 200);

    const deleteAgain = await request(app)
      .delete(`/api/water-logs/${entry1Id}`)
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken);
    assert.equal(deleteAgain.status, 404);

    const afterDelete = await request(app)
      .get('/api/water-logs?date=2026-01-15')
      .set('Cookie', userA.cookie);
    assert.deepEqual(afterDelete.body.data.summary, { total_ml: 500, entry_count: 1 });
  } finally {
    if (createdEmails.length > 0) {
      const placeholders = createdEmails.map(() => '?').join(', ');
      await pool.execute(`DELETE FROM users WHERE email IN (${placeholders})`, createdEmails);
    }
    await pool.end();
  }
});
