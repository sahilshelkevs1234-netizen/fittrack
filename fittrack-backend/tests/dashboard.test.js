import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { estimateDailyCalorieTarget } from '../src/utils/calories.js';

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

test('estimateDailyCalorieTarget handles missing inputs and goal adjustments', () => {
  const profile = { age: 25, gender: 'Male', height: 175, weight: 70, activity_level: 'moderately_active' };
  assert.equal(estimateDailyCalorieTarget(null, { goal_type: 'weight_loss' }), null);
  assert.equal(estimateDailyCalorieTarget(profile, null), null);

  // BMR = 700 + 1093.75 - 125 + 5 = 1673.75; TDEE = 1673.75 * 1.55 = 2594.3125
  assert.equal(estimateDailyCalorieTarget(profile, { goal_type: 'weight_maintenance' }), 2594);
  assert.equal(estimateDailyCalorieTarget(profile, { goal_type: 'weight_loss' }), 2094);
  assert.equal(estimateDailyCalorieTarget(profile, { goal_type: 'weight_gain' }), 2894);
});

test('unauthenticated request to GET /api/dashboard returns 401', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  const response = await request(app).get('/api/dashboard');
  assert.equal(response.status, 401);
});
