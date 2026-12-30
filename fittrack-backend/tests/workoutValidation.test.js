import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { handleValidationErrors } from '../src/validators/authValidators.js';
import {
  createWorkoutLogValidation,
  listWorkoutLogsValidation,
  updateWorkoutLogValidation,
  workoutLogIdValidation,
  workoutSearchValidation
} from '../src/validators/workoutValidators.js';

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
  app.get('/workouts', workoutSearchValidation, handleValidationErrors, (_req, res) => res.json({ ok: true }));
  app.get('/workout-logs', listWorkoutLogsValidation, handleValidationErrors, (_req, res) => res.json({ ok: true }));
  app.post('/workout-logs', createWorkoutLogValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  app.put('/workout-logs/:id', updateWorkoutLogValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id, body: req.body });
  });
  app.delete('/workout-logs/:id', workoutLogIdValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id });
  });
  return app;
}

test('unauthenticated requests to workout-log endpoints return 401', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  for (const [method, path] of [
    ['get', '/api/workout-logs'],
    ['post', '/api/workout-logs'],
    ['put', '/api/workout-logs/1'],
    ['delete', '/api/workout-logs/1']
  ]) {
    const response = await request(app)[method](path);
    assert.equal(response.status, 401, `${method.toUpperCase()} ${path}`);
  }
});

test('workout and workout-log validators enforce IDs, durations, search and dates', async () => {
  const app = createValidatorApp();

  assert.equal((await request(app).get('/workouts?search=run&activity_type=Cardio')).status, 200);
  assert.equal((await request(app).get('/workouts?category=Strength')).status, 200);
  assert.equal((await request(app).get(`/workouts?search=${'a'.repeat(101)}`)).status, 400);
  assert.equal((await request(app).get(`/workouts?activity_type=${'a'.repeat(41)}`)).status, 400);

  assert.equal((await request(app).get('/workout-logs?date=2026-01-15')).status, 200);
  assert.equal((await request(app).get('/workout-logs?date=2026-02-30')).status, 400);

  assert.equal(
    (await request(app).post('/workout-logs').send({ workout_id: 1, duration_minutes: 30, log_date: '2026-01-15' })).status,
    200
  );

  for (const invalidBody of [
    { workout_id: 0, duration_minutes: 30, log_date: '2026-01-15' },
    { workout_id: 'abc', duration_minutes: 30, log_date: '2026-01-15' },
    { workout_id: true, duration_minutes: 30, log_date: '2026-01-15' },
    { workout_id: 1, duration_minutes: 0, log_date: '2026-01-15' },
    { workout_id: 1, duration_minutes: -10, log_date: '2026-01-15' },
    { workout_id: 1, duration_minutes: 30.5, log_date: '2026-01-15' },
    { workout_id: 1, duration_minutes: 4294967296, log_date: '2026-01-15' },
    { workout_id: 1, duration_minutes: true, log_date: '2026-01-15' },
    { workout_id: 1, duration_minutes: 30, log_date: '2026-02-30' },
    { workout_id: 1, duration_minutes: 30, log_date: '15-01-2026' }
  ]) {
    const res = await request(app).post('/workout-logs').send(invalidBody);
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  }

  assert.equal((await request(app).delete('/workout-logs/abc')).status, 400);
});
