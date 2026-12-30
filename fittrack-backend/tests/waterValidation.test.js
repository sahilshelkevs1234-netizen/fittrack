import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { handleValidationErrors } from '../src/validators/authValidators.js';
import {
  createWaterLogValidation,
  listWaterLogsValidation,
  updateWaterLogValidation,
  waterLogIdValidation
} from '../src/validators/waterValidators.js';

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
  app.get('/water-logs', listWaterLogsValidation, handleValidationErrors, (_req, res) => res.json({ ok: true }));
  app.post('/water-logs', createWaterLogValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  app.put('/water-logs/:id', updateWaterLogValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id, body: req.body });
  });
  app.delete('/water-logs/:id', waterLogIdValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id });
  });
  return app;
}

test('unauthenticated requests to water-log endpoints return 401', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  for (const [method, path] of [
    ['get', '/api/water-logs'],
    ['post', '/api/water-logs'],
    ['put', '/api/water-logs/1'],
    ['delete', '/api/water-logs/1']
  ]) {
    const response = await request(app)[method](path);
    assert.equal(response.status, 401, `${method.toUpperCase()} ${path}`);
  }
});

test('water-log validators enforce positive integer amounts, dates and IDs', async () => {
  const app = createValidatorApp();

  assert.equal((await request(app).get('/water-logs?date=2026-01-15')).status, 200);
  assert.equal((await request(app).get('/water-logs?date=2026-02-30')).status, 400);

  for (const validAmount of [1, 250, 1500]) {
    const res = await request(app).post('/water-logs').send({ amount_ml: validAmount, log_date: '2026-01-15' });
    assert.equal(res.status, 200);
  }

  for (const invalidBody of [
    { amount_ml: 0, log_date: '2026-01-15' },
    { amount_ml: -250, log_date: '2026-01-15' },
    { amount_ml: 250.5, log_date: '2026-01-15' },
    { amount_ml: 4294967296, log_date: '2026-01-15' },
    { amount_ml: 'abc', log_date: '2026-01-15' },
    { amount_ml: true, log_date: '2026-01-15' },
    { amount_ml: 250, log_date: '2026-02-30' },
    { amount_ml: 250, log_date: '15-01-2026' }
  ]) {
    const res = await request(app).post('/water-logs').send(invalidBody);
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  }

  assert.equal((await request(app).delete('/water-logs/abc')).status, 400);
  assert.equal((await request(app).put('/water-logs/0').send({ amount_ml: 250, log_date: '2026-01-15' })).status, 400);
});
