import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { calculateCalories, roundCalories } from '../src/utils/calories.js';
import { handleValidationErrors } from '../src/validators/authValidators.js';
import {
  createFoodLogValidation,
  foodLogIdValidation,
  foodSearchValidation,
  listFoodLogsValidation,
  updateFoodLogValidation
} from '../src/validators/foodValidators.js';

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
  app.get('/foods', foodSearchValidation, handleValidationErrors, (_req, res) => res.json({ ok: true }));
  app.get('/food-logs', listFoodLogsValidation, handleValidationErrors, (_req, res) => res.json({ ok: true }));
  app.post('/food-logs', createFoodLogValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  app.put('/food-logs/:id', updateFoodLogValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id, body: req.body });
  });
  app.delete('/food-logs/:id', foodLogIdValidation, handleValidationErrors, (req, res) => {
    res.json({ ok: true, id: req.params.id });
  });
  return app;
}

test('calorie calculation follows (calories_per_100g * quantity_grams) / 100 rounded to 2 decimals', () => {
  assert.equal(calculateCalories(130, 150), 195);
  assert.equal(calculateCalories(297, 33.33), 98.99);
  assert.equal(calculateCalories(52, 125.5), 65.26);
  assert.equal(calculateCalories(0, 200), 0);
  assert.equal(roundCalories(10.1 + 20.2), 30.3);
});

test('unauthenticated requests to food-log endpoints return 401', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  for (const [method, path] of [
    ['get', '/api/food-logs'],
    ['post', '/api/food-logs'],
    ['put', '/api/food-logs/1'],
    ['delete', '/api/food-logs/1']
  ]) {
    const response = await request(app)[method](path);
    assert.equal(response.status, 401, `${method.toUpperCase()} ${path}`);
  }
});

test('food and food-log validators enforce bounds, meal types and dates', async () => {
  const app = createValidatorApp();

  assert.equal((await request(app).get('/foods?search=rice')).status, 200);
  assert.equal((await request(app).get(`/foods?search=${'a'.repeat(101)}`)).status, 400);

  assert.equal((await request(app).get('/food-logs?date=2026-01-15&meal_type=breakfast')).status, 200);
  assert.equal((await request(app).get('/food-logs?date=2026-02-30')).status, 400);
  assert.equal((await request(app).get('/food-logs?meal_type=brunch')).status, 400);

  const valid = await request(app).post('/food-logs').send({
    food_id: 1,
    quantity_grams: 150.5,
    meal_type: 'evening_snacks',
    log_date: '2026-01-15'
  });
  assert.equal(valid.status, 200);

  for (const invalidBody of [
    { food_id: 0, quantity_grams: 100, meal_type: 'lunch', log_date: '2026-01-15' },
    { food_id: 'abc', quantity_grams: 100, meal_type: 'lunch', log_date: '2026-01-15' },
    { food_id: true, quantity_grams: 100, meal_type: 'lunch', log_date: '2026-01-15' },
    { food_id: 1, quantity_grams: 0, meal_type: 'lunch', log_date: '2026-01-15' },
    { food_id: 1, quantity_grams: -50, meal_type: 'lunch', log_date: '2026-01-15' },
    { food_id: 1, quantity_grams: true, meal_type: 'lunch', log_date: '2026-01-15' },
    { food_id: 1, quantity_grams: 100, meal_type: 'brunch', log_date: '2026-01-15' },
    { food_id: 1, quantity_grams: 100, meal_type: 'lunch', log_date: '2026-02-30' },
    { food_id: 1, quantity_grams: 100, meal_type: 'lunch', log_date: '15-01-2026' }
  ]) {
    const response = await request(app).post('/food-logs').send(invalidBody);
    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  }

  assert.equal((await request(app).delete('/food-logs/abc')).status, 400);
});
