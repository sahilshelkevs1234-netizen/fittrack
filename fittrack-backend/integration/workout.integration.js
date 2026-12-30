import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { checkDatabase, readDatabaseConfig } from '../src/config/db.js';
import { loadEnvironment } from '../src/config/serverConfig.js';
import { applySchema, applySessionsMigration, createDatabase, seedCatalogue } from '../database/tasks.js';
import { testDatabaseConfig } from './testDatabase.js';

const ORIGIN = 'http://localhost:5173';
const COOKIE_NAME = 'fittrack_session';

function extractCookie(setCookieHeader) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  const line = cookies.find(item => item.startsWith(`${COOKIE_NAME}=`));
  return line ? line.split(';')[0] : null;
}

async function registerAndLogin(app, createdEmails, name) {
  const email = `p7-test-${randomUUID()}@example.com`;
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

test('Workout catalogue and workout logs MySQL integration', async t => {
  const env = loadEnvironment();
  const dbConfig = testDatabaseConfig(readDatabaseConfig(env), env.DB_TEST_NAME || 'fittrack_test_db');
  await createDatabase(dbConfig);
  const pool = mysql.createPool(dbConfig);
  const createdEmails = [];

  try {
    await checkDatabase(pool);
    await applySchema(pool);
    await applySessionsMigration(pool);
    await seedCatalogue(pool);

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

    const userA = await registerAndLogin(app, createdEmails, 'Workout User A');
    const userB = await registerAndLogin(app, createdEmails, 'Workout User B');

    let walking;
    let running;
    let yoga;

    await t.test('GET /api/workouts lists seeded workouts and supports name/category search', async () => {
      const all = await request(app).get('/api/workouts');
      assert.equal(all.status, 200);
      assert.equal(all.body.success, true);
      assert.ok(all.body.data.workouts.length >= 7);

      walking = all.body.data.workouts.find(w => w.workout_name === 'Walking');
      running = all.body.data.workouts.find(w => w.workout_name === 'Running');
      yoga = all.body.data.workouts.find(w => w.workout_name === 'Yoga');
      assert.ok(walking && running && yoga);

      const byName = await request(app).get('/api/workouts?search=rUn');
      assert.equal(byName.status, 200);
      assert.deepEqual(byName.body.data.workouts.map(w => w.workout_name), ['Running']);

      const byCategory = await request(app).get('/api/workouts?category=strength');
      assert.equal(byCategory.status, 200);
      assert.ok(byCategory.body.data.workouts.length >= 2);
      assert.ok(byCategory.body.data.workouts.every(w => w.activity_type === 'Strength'));

      const byActivityType = await request(app).get('/api/workouts?activity_type=Mobility&search=yo');
      assert.equal(byActivityType.status, 200);
      assert.deepEqual(byActivityType.body.data.workouts.map(w => w.workout_name), ['Yoga']);

      const wildcard = await request(app).get('/api/workouts?search=%25');
      assert.equal(wildcard.status, 200);
      assert.equal(wildcard.body.data.workouts.length, 0);
    });

    await t.test('workout-logs enforce CSRF, snapshot catalogue fields, summarize duration/sessions, and isolate users', async () => {
      const noCsrf = await request(app)
        .post('/api/workout-logs')
        .set('Cookie', userA.cookie)
        .send({ workout_id: walking.id, duration_minutes: 30, log_date: '2026-01-15' });
      assert.equal(noCsrf.status, 403);

      const missingWorkout = await request(app)
        .post('/api/workout-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ workout_id: 99999999, duration_minutes: 30, log_date: '2026-01-15' });
      assert.equal(missingWorkout.status, 404);

      const log1 = await request(app)
        .post('/api/workout-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          user_id: userB.userId,
          workout_id: walking.id,
          workout_name_snapshot: 'Spoofed Workout',
          activity_type: 'Spoofed Type',
          duration_minutes: 30,
          log_date: '2026-01-15'
        });
      assert.equal(log1.status, 201);
      assert.equal(log1.body.data.log.workout_name, 'Walking');
      assert.equal(log1.body.data.log.activity_type, 'Cardio');
      assert.equal(log1.body.data.log.duration_minutes, 30);
      const log1Id = log1.body.data.log.id;

      const log2 = await request(app)
        .post('/api/workout-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ workout_id: yoga.id, duration_minutes: 45, log_date: '2026-01-15' });
      assert.equal(log2.status, 201);

      const otherDay = await request(app)
        .post('/api/workout-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ workout_id: running.id, duration_minutes: 25, log_date: '2026-01-16' });
      assert.equal(otherDay.status, 201);

      // Daily filter and summary.
      const dayList = await request(app)
        .get('/api/workout-logs?date=2026-01-15')
        .set('Cookie', userA.cookie);
      assert.equal(dayList.status, 200);
      assert.equal(dayList.body.data.logs.length, 2);
      assert.deepEqual(dayList.body.data.summary, { total_duration_minutes: 75, session_count: 2 });

      // Full history summary.
      const allList = await request(app).get('/api/workout-logs').set('Cookie', userA.cookie);
      assert.equal(allList.status, 200);
      assert.deepEqual(allList.body.data.summary, { total_duration_minutes: 100, session_count: 3 });

      // Update log1 to Running 40 min.
      const updated = await request(app)
        .put(`/api/workout-logs/${log1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ workout_id: running.id, duration_minutes: 40, log_date: '2026-01-15' });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.log.workout_name, 'Running');
      assert.equal(updated.body.data.log.duration_minutes, 40);

      // Ownership isolation.
      const userBList = await request(app).get('/api/workout-logs').set('Cookie', userB.cookie);
      assert.equal(userBList.status, 200);
      assert.equal(userBList.body.data.logs.length, 0);
      assert.deepEqual(userBList.body.data.summary, { total_duration_minutes: 0, session_count: 0 });

      const crossUpdate = await request(app)
        .put(`/api/workout-logs/${log1Id}`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ workout_id: walking.id, duration_minutes: 15, log_date: '2026-01-15' });
      assert.equal(crossUpdate.status, 404);

      const crossDelete = await request(app)
        .delete(`/api/workout-logs/${log1Id}`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken);
      assert.equal(crossDelete.status, 404);

      // Non-existent log ID.
      const missingLog = await request(app)
        .put('/api/workout-logs/99999999')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ workout_id: walking.id, duration_minutes: 15, log_date: '2026-01-15' });
      assert.equal(missingLog.status, 404);

      // Delete log1 and verify repeat delete returns 404.
      const deleted = await request(app)
        .delete(`/api/workout-logs/${log1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken);
      assert.equal(deleted.status, 200);

      const deleteAgain = await request(app)
        .delete(`/api/workout-logs/${log1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken);
      assert.equal(deleteAgain.status, 404);

      const afterDelete = await request(app)
        .get('/api/workout-logs?date=2026-01-15')
        .set('Cookie', userA.cookie);
      assert.deepEqual(afterDelete.body.data.summary, { total_duration_minutes: 45, session_count: 1 });
    });
  } finally {
    if (createdEmails.length > 0) {
      const placeholders = createdEmails.map(() => '?').join(', ');
      await pool.execute(`DELETE FROM users WHERE email IN (${placeholders})`, createdEmails);
    }
    await pool.end();
  }
});
