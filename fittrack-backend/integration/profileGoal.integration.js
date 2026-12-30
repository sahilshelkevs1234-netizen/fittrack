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
  const email = `p4-test-${randomUUID()}@example.com`;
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

test('Profiles and fitness goals MySQL integration', async t => {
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

    const userA = await registerAndLogin(app, createdEmails, 'User Alpha');
    const userB = await registerAndLogin(app, createdEmails, 'User Beta');

    await t.test('profile starts empty, can be created, retrieved, updated, and ignores client user_id', async () => {
      const initial = await request(app).get('/api/profile').set('Cookie', userA.cookie);
      assert.equal(initial.status, 200);
      assert.equal(initial.body.data.profile, null);

      const noCsrf = await request(app)
        .put('/api/profile')
        .set('Cookie', userA.cookie)
        .send({ age: 25, gender: 'Female', height: 165, weight: 60, activity_level: 'lightly_active' });
      assert.equal(noCsrf.status, 403);

      const created = await request(app)
        .put('/api/profile')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          user_id: userB.userId,
          age: 25,
          gender: 'Female',
          height: 165.5,
          weight: 60.25,
          activity_level: 'lightly_active'
        });
      assert.equal(created.status, 201);
      assert.equal(created.body.data.profile.age, 25);
      assert.equal(created.body.data.profile.height, 165.5);
      assert.equal(created.body.data.profile.weight, 60.25);

      const userBProfile = await request(app).get('/api/profile').set('Cookie', userB.cookie);
      assert.equal(userBProfile.status, 200);
      assert.equal(userBProfile.body.data.profile, null);

      const fetched = await request(app).get('/api/profile').set('Cookie', userA.cookie);
      assert.equal(fetched.status, 200);
      assert.equal(fetched.body.data.profile.gender, 'Female');

      const updated = await request(app)
        .put('/api/profile')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          user_id: userB.userId,
          age: 26,
          gender: 'Female',
          height: 166,
          weight: 59.5,
          activity_level: 'moderately_active'
        });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.profile.age, 26);
      assert.equal(updated.body.data.profile.weight, 59.5);
      assert.equal(updated.body.data.profile.activity_level, 'moderately_active');

      const [userBCount] = await pool.execute('SELECT COUNT(*) AS total FROM user_profiles WHERE user_id = ?', [userB.userId]);
      assert.equal(Number(userBCount[0].total), 0);
    });

    await t.test('goals support CRUD, ownership isolation, and single active goal per user', async () => {
      const noCsrf = await request(app)
        .post('/api/goals')
        .set('Cookie', userA.cookie)
        .send({ goal_type: 'weight_loss', target_weight: 55, start_date: '2026-01-10' });
      assert.equal(noCsrf.status, 403);

      const goal1 = await request(app)
        .post('/api/goals')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          user_id: userB.userId,
          goal_type: 'weight_loss',
          target_weight: 55.5,
          start_date: '2026-01-10'
        });
      assert.equal(goal1.status, 201);
      assert.equal(goal1.body.data.goal.is_active, true);
      assert.equal(goal1.body.data.goal.target_weight, 55.5);
      assert.equal(goal1.body.data.goal.start_date, '2026-01-10');
      const goal1Id = goal1.body.data.goal.id;

      const userBListEmpty = await request(app).get('/api/goals').set('Cookie', userB.cookie);
      assert.equal(userBListEmpty.status, 200);
      assert.equal(userBListEmpty.body.data.goals.length, 0);

      // Creating a second goal deactivates the first so only one goal is active per user.
      const goal2 = await request(app)
        .post('/api/goals')
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          goal_type: 'weight_maintenance',
          target_weight: null,
          start_date: '2026-02-01'
        });
      assert.equal(goal2.status, 201);
      assert.equal(goal2.body.data.goal.is_active, true);
      const goal2Id = goal2.body.data.goal.id;

      const listA = await request(app).get('/api/goals').set('Cookie', userA.cookie);
      assert.equal(listA.status, 200);
      assert.equal(listA.body.data.goals.length, 2);
      assert.equal(listA.body.data.goals.filter(goal => goal.is_active).length, 1);
      assert.equal(listA.body.data.goals.find(goal => goal.is_active).id, goal2Id);

      // Update goal1
      const updated = await request(app)
        .put(`/api/goals/${goal1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({
          goal_type: 'weight_gain',
          target_weight: 63,
          start_date: '2026-03-01'
        });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.goal.goal_type, 'weight_gain');
      assert.equal(updated.body.data.goal.target_weight, 63);
      assert.equal(updated.body.data.goal.start_date, '2026-03-01');
      assert.equal(updated.body.data.goal.is_active, false);

      // Activate goal1 -> deactivates goal2
      const activated = await request(app)
        .patch(`/api/goals/${goal1Id}/activate`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ is_active: true });
      assert.equal(activated.status, 200);
      assert.equal(activated.body.data.goal.is_active, true);

      const [activeRows] = await pool.execute(
        'SELECT id FROM fitness_goals WHERE user_id = ? AND is_active = TRUE',
        [userA.userId]
      );
      assert.deepEqual(activeRows.map(row => row.id), [goal1Id]);

      // Deactivate goal1 -> zero active goals
      const deactivated = await request(app)
        .patch(`/api/goals/${goal1Id}/activate`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ is_active: false });
      assert.equal(deactivated.status, 200);
      assert.equal(deactivated.body.data.goal.is_active, false);

      // Ownership isolation: userB cannot update, activate, or delete userA's goal
      const crossUpdate = await request(app)
        .put(`/api/goals/${goal1Id}`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ goal_type: 'weight_loss', target_weight: 50, start_date: '2026-01-01' });
      assert.equal(crossUpdate.status, 404);

      const crossActivate = await request(app)
        .patch(`/api/goals/${goal1Id}/activate`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ is_active: true });
      assert.equal(crossActivate.status, 404);

      const crossDelete = await request(app)
        .delete(`/api/goals/${goal1Id}`)
        .set('Cookie', userB.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userB.csrfToken);
      assert.equal(crossDelete.status, 404);

      // Owner deletes goal1; deleting again returns 404
      const deleted = await request(app)
        .delete(`/api/goals/${goal1Id}`)
        .set('Cookie', userA.cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', userA.csrfToken);
      assert.equal(deleted.status, 200);

      const deleteAgain = await request(app)
        .delete(`/api/goals/${goal1Id}`)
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
