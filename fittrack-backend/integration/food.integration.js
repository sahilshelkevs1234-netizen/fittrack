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
  const email = `p5-test-${randomUUID()}@example.com`;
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

test('Food catalogue and food logs MySQL integration', async t => {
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

    const userA = await registerAndLogin(app, createdEmails, 'Food User A');
    const userB = await registerAndLogin(app, createdEmails, 'Food User B');

    let rice;
    let paneer;
    let banana;

    await t.test('GET /api/foods lists seeded foods and supports safe case-insensitive search', async () => {
      const all = await request(app).get('/api/foods');
      assert.equal(all.status, 200);
      assert.equal(all.body.success, true);
      assert.ok(all.body.data.foods.length >= 10);

      rice = all.body.data.foods.find(f => f.food_name === 'Rice');
      paneer = all.body.data.foods.find(f => f.food_name === 'Paneer');
      banana = all.body.data.foods.find(f => f.food_name === 'Banana');
      assert.ok(rice && paneer && banana);
      assert.equal(typeof rice.calories_per_100g, 'number');

      const search = await request(app).get('/api/foods?search=paN');
      assert.equal(search.status, 200);
      assert.deepEqual(search.body.data.foods.map(f => f.food_name), ['Paneer']);

      // Wildcard characters must be treated literally.
      const wildcard = await request(app).get('/api/foods?search=%25');
      assert.equal(wildcard.status, 200);
      assert.equal(wildcard.body.data.foods.length, 0);
    });

    await t.test('food-logs enforce CSRF, calculate calories server-side, summarize daily meals, and isolate users', async () => {
      const noCsrf = await request(app)
        .post('/api/food-logs')
        .set('Cookie', userA.cookie)
        .send({ food_id: rice.id, quantity_grams: 150, meal_type: 'lunch', log_date: '2026-01-15' });
      assert.equal(noCsrf.status, 403);

      const unknownFood = await request(app)
        .post('/api/food-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ food_id: 99999999, quantity_grams: 100, meal_type: 'lunch', log_date: '2026-01-15' });
      assert.equal(unknownFood.status, 404);

      const log1 = await request(app)
        .post('/api/food-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          user_id: userB.userId,
          food_id: banana.id,
          food_name_snapshot: 'Spoofed Food',
          quantity_grams: 120,
          total_calories: 9999,
          meal_type: 'breakfast',
          log_date: '2026-01-15'
        });
      assert.equal(log1.status, 201);
      const expectedBanana = calculateCalories(banana.calories_per_100g, 120);
      assert.equal(log1.body.data.log.food_name, 'Banana');
      assert.equal(log1.body.data.log.total_calories, expectedBanana);
      const log1Id = log1.body.data.log.id;

      const log2 = await request(app)
        .post('/api/food-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          food_id: rice.id,
          quantity_grams: 150,
          meal_type: 'lunch',
          log_date: '2026-01-15'
        });
      assert.equal(log2.status, 201);
      const expectedRice = calculateCalories(rice.calories_per_100g, 150);

      // Different date log should be excluded when filtering by 2026-01-15.
      const otherDay = await request(app)
        .post('/api/food-logs')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          food_id: paneer.id,
          quantity_grams: 100,
          meal_type: 'dinner',
          log_date: '2026-01-16'
        });
      assert.equal(otherDay.status, 201);

      const dayList = await request(app)
        .get('/api/food-logs?date=2026-01-15')
        .set('Cookie', userA.cookie);
      assert.equal(dayList.status, 200);
      assert.equal(dayList.body.data.logs.length, 2);
      assert.equal(dayList.body.data.summary.total_calories, Math.round((expectedBanana + expectedRice) * 100) / 100);
      assert.deepEqual(dayList.body.data.summary.meals, {
        breakfast: expectedBanana,
        lunch: expectedRice,
        evening_snacks: 0,
        dinner: 0
      });

      const lunchOnly = await request(app)
        .get('/api/food-logs?date=2026-01-15&meal_type=lunch')
        .set('Cookie', userA.cookie);
      assert.equal(lunchOnly.status, 200);
      assert.equal(lunchOnly.body.data.logs.length, 1);
      assert.equal(lunchOnly.body.data.summary.total_calories, expectedRice);

      // Update log1 to Paneer 75.5g for evening_snacks and verify backend recalculation.
      const updated = await request(app)
        .put(`/api/food-logs/${log1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          food_id: paneer.id,
          quantity_grams: 75.5,
          total_calories: 1,
          meal_type: 'evening_snacks',
          log_date: '2026-01-15'
        });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.log.food_name, 'Paneer');
      assert.equal(updated.body.data.log.meal_type, 'evening_snacks');
      assert.equal(updated.body.data.log.total_calories, calculateCalories(paneer.calories_per_100g, 75.5));

      // Ownership isolation for user B.
      const userBList = await request(app).get('/api/food-logs?date=2026-01-15').set('Cookie', userB.cookie);
      assert.equal(userBList.status, 200);
      assert.equal(userBList.body.data.logs.length, 0);
      assert.equal(userBList.body.data.summary.total_calories, 0);

      const crossUpdate = await request(app)
        .put(`/api/food-logs/${log1Id}`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ food_id: rice.id, quantity_grams: 100, meal_type: 'lunch', log_date: '2026-01-15' });
      assert.equal(crossUpdate.status, 404);

      const crossDelete = await request(app)
        .delete(`/api/food-logs/${log1Id}`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken);
      assert.equal(crossDelete.status, 404);

      // Owner deletes log1; repeat delete returns 404.
      const deleted = await request(app)
        .delete(`/api/food-logs/${log1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken);
      assert.equal(deleted.status, 200);

      const deleteAgain = await request(app)
        .delete(`/api/food-logs/${log1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken);
      assert.equal(deleteAgain.status, 404);
    });
  } finally {
    if (createdEmails.length > 0) {
      const placeholders = createdEmails.map(() => '?').join(', ');
      await pool.execute(`DELETE FROM users WHERE email IN (${placeholders})`, createdEmails);
    }
    await pool.end();
  }
});
