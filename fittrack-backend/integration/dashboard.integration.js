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
import { calculateCalories, estimateDailyCalorieTarget } from '../src/utils/calories.js';
import { testDatabaseConfig } from './testDatabase.js';

const ORIGIN = 'http://localhost:5173';
const COOKIE_NAME = 'fittrack_session';

function extractCookie(setCookieHeader) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  const line = cookies.find(item => item.startsWith(`${COOKIE_NAME}=`));
  return line ? line.split(';')[0] : null;
}

async function registerAndLogin(app, createdEmails, name) {
  const email = `p8-test-${randomUUID()}@example.com`;
  const password = 'ValidPassword123!';
  createdEmails.push(email);

  const reg = await request(app).post('/api/auth/register').send({ name, email, password });
  assert.equal(reg.status, 201);

  const login = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(login.status, 200);

  return {
    userId: reg.body.data.user.id,
    email,
    cookie: extractCookie(login.headers['set-cookie']),
    csrfToken: login.body.data.csrfToken
  };
}

test('Dashboard API MySQL integration', async () => {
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

    const userA = await registerAndLogin(app, createdEmails, 'Dashboard User A');
    const userB = await registerAndLogin(app, createdEmails, 'Dashboard User B');

    // Invalid date returns 400.
    const badDate = await request(app)
      .get('/api/dashboard?date=2026-02-30')
      .set('Cookie', userA.cookie);
    assert.equal(badDate.status, 400);

    // Missing profile, missing goal, empty logs return nulls/zeros safely.
    const today = new Date().toISOString().slice(0, 10);
    const empty = await request(app).get('/api/dashboard').set('Cookie', userA.cookie);
    assert.equal(empty.status, 200);
    assert.equal(empty.body.data.date, today);
    assert.equal(empty.body.data.user.email, userA.email);
    assert.equal(empty.body.data.profile, null);
    assert.equal(empty.body.data.active_goal, null);
    assert.deepEqual(empty.body.data.calories, { target: null, consumed: 0, remaining: null });
    assert.deepEqual(empty.body.data.water, { total_ml: 0, entry_count: 0 });
    assert.deepEqual(empty.body.data.workouts, { total_duration_minutes: 0, session_count: 0 });

    // Seed profile, active goal, and logs for userA on 2026-01-15 and 2026-01-16.
    const profilePayload = { age: 25, gender: 'Male', height: 175, weight: 70, activity_level: 'moderately_active' };
    const profileRes = await request(app)
      .put('/api/profile')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send(profilePayload);
    assert.equal(profileRes.status, 201);

    const goalRes = await request(app)
      .post('/api/goals')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ goal_type: 'weight_loss', target_weight: 65, start_date: '2026-01-01' });
    assert.equal(goalRes.status, 201);

    const foodsRes = await request(app).get('/api/foods');
    const rice = foodsRes.body.data.foods.find(f => f.food_name === 'Rice');
    const workoutsRes = await request(app).get('/api/workouts');
    const running = workoutsRes.body.data.workouts.find(w => w.workout_name === 'Running');

    await request(app)
      .post('/api/food-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ food_id: rice.id, quantity_grams: 200, meal_type: 'lunch', log_date: '2026-01-15' });
    await request(app)
      .post('/api/food-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ food_id: rice.id, quantity_grams: 100, meal_type: 'dinner', log_date: '2026-01-16' });

    await request(app)
      .post('/api/water-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 300, log_date: '2026-01-15' });
    await request(app)
      .post('/api/water-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ amount_ml: 500, log_date: '2026-01-15' });

    await request(app)
      .post('/api/workout-logs')
      .set('Cookie', userA.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', userA.csrfToken)
      .send({ workout_id: running.id, duration_minutes: 35, log_date: '2026-01-15' });

    const expectedTarget = estimateDailyCalorieTarget(profilePayload, { goal_type: 'weight_loss' });
    const expectedDay15Calories = calculateCalories(rice.calories_per_100g, 200);
    const expectedDay16Calories = calculateCalories(rice.calories_per_100g, 100);

    // Historical date 2026-01-15 returns accurate totals.
    const day15 = await request(app)
      .get('/api/dashboard?date=2026-01-15')
      .set('Cookie', userA.cookie);
    assert.equal(day15.status, 200);
    assert.equal(day15.body.data.date, '2026-01-15');
    assert.equal(day15.body.data.profile.age, 25);
    assert.equal(day15.body.data.active_goal.goal_type, 'weight_loss');
    assert.deepEqual(day15.body.data.calories, {
      target: expectedTarget,
      consumed: expectedDay15Calories,
      remaining: expectedTarget - expectedDay15Calories
    });
    assert.deepEqual(day15.body.data.water, { total_ml: 800, entry_count: 2 });
    assert.deepEqual(day15.body.data.workouts, { total_duration_minutes: 35, session_count: 1 });

    // Historical date 2026-01-16 returns only day 16 records.
    const day16 = await request(app)
      .get('/api/dashboard?date=2026-01-16')
      .set('Cookie', userA.cookie);
    assert.equal(day16.status, 200);
    assert.equal(day16.body.data.calories.consumed, expectedDay16Calories);
    assert.deepEqual(day16.body.data.water, { total_ml: 0, entry_count: 0 });
    assert.deepEqual(day16.body.data.workouts, { total_duration_minutes: 0, session_count: 0 });

    // Cross-user isolation: userB does not see userA's data even if passing user_id query param.
    const userBDash = await request(app)
      .get(`/api/dashboard?date=2026-01-15&user_id=${userA.userId}`)
      .set('Cookie', userB.cookie);
    assert.equal(userBDash.status, 200);
    assert.equal(userBDash.body.data.user.id, userB.userId);
    assert.equal(userBDash.body.data.profile, null);
    assert.equal(userBDash.body.data.active_goal, null);
    assert.deepEqual(userBDash.body.data.calories, { target: null, consumed: 0, remaining: null });
    assert.deepEqual(userBDash.body.data.water, { total_ml: 0, entry_count: 0 });
    assert.deepEqual(userBDash.body.data.workouts, { total_duration_minutes: 0, session_count: 0 });
  } finally {
    if (createdEmails.length > 0) {
      const placeholders = createdEmails.map(() => '?').join(', ');
      await pool.execute(`DELETE FROM users WHERE email IN (${placeholders})`, createdEmails);
    }
    await pool.end();
  }
});
