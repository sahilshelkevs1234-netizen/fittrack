import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { handleValidationErrors } from '../src/validators/authValidators.js';
import {
  activateGoalValidation,
  createGoalValidation,
  goalIdValidation,
  updateGoalValidation
} from '../src/validators/goalValidators.js';
import { upsertProfileValidation } from '../src/validators/profileValidators.js';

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

function createValidatorApp() {
  const app = express();
  app.use(express.json());
  app.put('/profile', upsertProfileValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  app.post('/goals', createGoalValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  app.put('/goals/:id', updateGoalValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id, body: req.body });
  });
  app.patch('/goals/:id/activate', activateGoalValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id, body: req.body });
  });
  app.delete('/goals/:id', goalIdValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id });
  });
  return app;
}

test('unauthenticated requests to profile and goal endpoints return 401', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  for (const [method, path] of [
    ['get', '/api/profile'],
    ['put', '/api/profile'],
    ['get', '/api/goals'],
    ['post', '/api/goals'],
    ['put', '/api/goals/1'],
    ['patch', '/api/goals/1/activate'],
    ['delete', '/api/goals/1']
  ]) {
    const response = await request(app)[method](path);
    assert.equal(response.status, 401, `${method.toUpperCase()} ${path}`);
  }
});

test('profile validator enforces schema-compatible bounds', async () => {
  const app = createValidatorApp();

  const valid = await request(app).put('/profile').send({
    age: 22,
    gender: 'Male',
    height: 175.5,
    weight: 70.25,
    activity_level: 'moderately_active'
  });
  assert.equal(valid.status, 200);

  for (const invalidBody of [
    { age: 17, gender: 'Male', height: 175, weight: 70, activity_level: 'sedentary' },
    { age: 121, gender: 'Male', height: 175, weight: 70, activity_level: 'sedentary' },
    { age: 22.5, gender: 'Male', height: 175, weight: 70, activity_level: 'sedentary' },
    { age: 22, gender: ' ', height: 175, weight: 70, activity_level: 'sedentary' },
    { age: 22, gender: 'Male', height: 0, weight: 70, activity_level: 'sedentary' },
    { age: 22, gender: 'Male', height: 1000, weight: 70, activity_level: 'sedentary' },
    { age: 22, gender: 'Male', height: 175, weight: -5, activity_level: 'sedentary' },
    { age: 22, gender: 'Male', height: 175, weight: 70, activity_level: 'extreme' },
    { age: true, gender: 'Male', height: 175, weight: 70, activity_level: 'sedentary' }
  ]) {
    const response = await request(app).put('/profile').send(invalidBody);
    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  }
});

test('goal validators enforce enum, weight, calendar date, id and strict boolean', async () => {
  const app = createValidatorApp();

  const validCreate = await request(app).post('/goals').send({
    goal_type: 'weight_maintenance',
    target_weight: null,
    start_date: '2026-01-15'
  });
  assert.equal(validCreate.status, 200);

  for (const invalidGoal of [
    { goal_type: 'maintenance', target_weight: 70, start_date: '2026-01-15' },
    { goal_type: 'weight_loss', target_weight: 0, start_date: '2026-01-15' },
    { goal_type: 'weight_loss', target_weight: 10000, start_date: '2026-01-15' },
    { goal_type: 'weight_loss', target_weight: 65, start_date: '2026-02-30' },
    { goal_type: 'weight_loss', target_weight: 65, start_date: '15-01-2026' }
  ]) {
    const response = await request(app).post('/goals').send(invalidGoal);
    assert.equal(response.status, 400);
  }

  const invalidId = await request(app).delete('/goals/abc');
  assert.equal(invalidId.status, 400);

  const invalidActivate = await request(app).patch('/goals/1/activate').send({ is_active: 'yes' });
  assert.equal(invalidActivate.status, 400);

  const validActivate = await request(app).patch('/goals/1/activate').send({ is_active: false });
  assert.equal(validActivate.status, 200);
});
