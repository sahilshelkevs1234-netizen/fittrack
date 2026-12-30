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
import { calculateCalories } from '../src/utils/calories.js';
import { testDatabaseConfig } from './testDatabase.js';

const ORIGIN = 'http://localhost:5173';
const COOKIE_NAME = 'fittrack_session';

function extractCookie(setCookieHeader) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  const line = cookies.find(item => item.startsWith(`${COOKIE_NAME}=`));
  return line ? line.split(';')[0] : null;
}

async function registerAndLogin(app, createdEmails, name) {
  const email = `p9-test-${randomUUID()}@example.com`;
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

test('Progress API MySQL integration', async () => {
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

    const userA = await registerAndLogin(app, createdEmails, 'Progress User A');
    const userB = await registerAndLogin(app, createdEmails, 'Progress User B');

    // Validation checks.
    assert.equal((await request(app).get('/api/progress?start_date=2026-02-30').set('Cookie', userA.cookie)).status, 400);
    assert.equal((await request(app).get('/api/progress?start_date=2026-01-20&end_date=2026-01-10').set('Cookie', userA.cookie)).status, 400);
    assert.equal((await request(app).get('/api/progress?start_date=2025-01-01&end_date=2026-01-02').set('Cookie', userA.cookie)).status, 400);

    // Default 7-day range with empty history.
    const empty = await request(app).get('/api/progress').set('Cookie', userA.cookie);
    assert.equal(empty.status, 200);
    assert.equal(empty.body.data.range.days, 7);
    assert.equal(empty.body.data.daily.length, 7);
    assert.deepEqual(empty.body.data.weight_history, []);
    assert.equal(empty.body.data.active_goal, null);
    for (const day of empty.body.data.daily) {
      assert.equal(day.calories, 0);
      assert.equal(day.water_ml, 0);
      assert.equal(day.workout_duration_minutes, 0);
      assert.equal(day.workout_sessions, 0);
    }

    // Seed active goal, logs, and weight history for userA across 2026-01-10..2026-01-12.
    await request(app)
      .post('/api/goals')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ goal_type: 'weight_loss', target_weight: 65, start_date: '2026-01-01' });

    const rice = (await request(app).get('/api/foods')).body.data.foods.find(f => f.food_name === 'Rice');
    const running = (await request(app).get('/api/workouts')).body.data.workouts.find(w => w.workout_name === 'Running');

    await request(app).post('/api/food-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ food_id: rice.id, quantity_grams: 100, meal_type: 'breakfast', log_date: '2026-01-10' });
    await request(app).post('/api/food-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ food_id: rice.id, quantity_grams: 150, meal_type: 'lunch', log_date: '2026-01-10' });
    await request(app).post('/api/food-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ food_id: rice.id, quantity_grams: 200, meal_type: 'dinner', log_date: '2026-01-12' });

    await request(app).post('/api/water-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 250, log_date: '2026-01-10' });
    await request(app).post('/api/water-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 500, log_date: '2026-01-10' });

    await request(app).post('/api/workout-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ workout_id: running.id, duration_minutes: 30, log_date: '2026-01-10' });
    await request(app).post('/api/workout-logs').set('Cookie', userA.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', userA.csrfToken)
      .send({ workout_id: running.id, duration_minutes: 20, log_date: '2026-01-10' });

    // Weight records (one inside range, one outside range; no weight on 2026-01-11).
    await pool.execute(
      'INSERT INTO weight_history (user_id, weight_kg, recorded_date) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)',
      [
        userA.userId, 71.25, '2026-01-10',
        userA.userId, 70.8, '2026-01-12',
        userA.userId, 72.0, '2026-01-01'
      ]
    );

    const custom = await request(app)
      .get('/api/progress?start_date=2026-01-10&end_date=2026-01-12')
      .set('Cookie', userA.cookie);
    assert.equal(custom.status, 200);
    assert.deepEqual(custom.body.data.range, { start_date: '2026-01-10', end_date: '2026-01-12', days: 3 });

    const expectedDay10Cal = calculateCalories(rice.calories_per_100g, 250);
    const expectedDay12Cal = calculateCalories(rice.calories_per_100g, 200);
    assert.deepEqual(custom.body.data.daily, [
      { date: '2026-01-10', calories: expectedDay10Cal, water_ml: 750, workout_duration_minutes: 50, workout_sessions: 2 },
      { date: '2026-01-11', calories: 0, water_ml: 0, workout_duration_minutes: 0, workout_sessions: 0 },
      { date: '2026-01-12', calories: expectedDay12Cal, water_ml: 0, workout_duration_minutes: 0, workout_sessions: 0 }
    ]);

    assert.equal(custom.body.data.weight_history.length, 2);
    assert.equal(custom.body.data.weight_history[0].weight_kg, 71.25);
    assert.equal(custom.body.data.weight_history[0].recorded_date, '2026-01-10');
    assert.equal(custom.body.data.weight_history[1].weight_kg, 70.8);
    assert.equal(custom.body.data.weight_history[1].recorded_date, '2026-01-12');
    assert.equal(custom.body.data.active_goal.goal_type, 'weight_loss');

    // User isolation (even with spoofed user_id query param).
    const userBProgress = await request(app)
      .get(`/api/progress?start_date=2026-01-10&end_date=2026-01-12&user_id=${userA.userId}`)
      .set('Cookie', userB.cookie);
    assert.equal(userBProgress.status, 200);
    assert.deepEqual(userBProgress.body.data.weight_history, []);
    assert.equal(userBProgress.body.data.active_goal, null);
    for (const day of userBProgress.body.data.daily) {
      assert.equal(day.calories, 0);
      assert.equal(day.water_ml, 0);
      assert.equal(day.workout_duration_minutes, 0);
      assert.equal(day.workout_sessions, 0);
    }
  } finally {
    if (createdEmails.length > 0) {
      const placeholders = createdEmails.map(() => '?').join(', ');
      await pool.execute(`DELETE FROM users WHERE email IN (${placeholders})`, createdEmails);
    }
    await pool.end();
  }
});
