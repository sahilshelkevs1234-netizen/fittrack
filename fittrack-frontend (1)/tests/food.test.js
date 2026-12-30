import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoodService, toApiMealType, fromApiMealType } from '../src/foodApi.js';

function makeMockClient(handler) {
  const calls = [];
  const call = (method) => async (path, arg2, arg3) => {
    const body = method === 'GET' || method === 'DELETE' ? undefined : arg2;
    const options = method === 'GET' || method === 'DELETE' ? arg2 : arg3;
    calls.push({ method, path, body, options });
    return handler({ method, path, body, options });
  };
  return {
    calls,
    client: {
      get: call('GET'),
      post: call('POST'),
      put: call('PUT'),
      patch: call('PATCH'),
      delete: call('DELETE'),
    },
  };
}

test('meal type label mappings round-trip correctly', () => {
  assert.equal(toApiMealType('Evening Snacks'), 'evening_snacks');
  assert.equal(fromApiMealType('breakfast'), 'Breakfast');
});

test('listFoods supports optional search query', async () => {
  const foods = [{ id: 1, food_name: 'Oats', calories_per_100g: 389, category: 'Grains' }];
  const { calls, client } = makeMockClient(async () => ({ success: true, data: { foods } }));
  const api = createFoodService(client);

  assert.deepEqual(await api.listFoods(), foods);
  assert.deepEqual(await api.listFoods('  oats  '), foods);
  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/foods'],
    ['GET', '/foods?search=oats'],
  ]);
});

test('food logs CRUD uses /food-logs endpoints and CSRF headers for mutations', async () => {
  const log = { id: 5, food_id: 1, food_name: 'Oats', meal_type: 'breakfast', quantity_grams: 100, total_calories: 389, log_date: '2026-12-29' };
  const summary = { total_calories: 389, meals: { breakfast: 389, lunch: 0, evening_snacks: 0, dinner: 0 } };
  const { calls, client } = makeMockClient(async ({ method }) => {
    if (method === 'GET') return { success: true, data: { logs: [log], summary } };
    if (method === 'DELETE') return { success: true, data: null };
    return { success: true, data: { log } };
  });
  const api = createFoodService(client);

  assert.deepEqual(await api.listFoodLogs({ date: '2026-12-29', mealType: 'breakfast' }), { logs: [log], summary });
  assert.deepEqual(await api.createFoodLog({ food_id: 1, quantity_grams: 100, meal_type: 'breakfast', log_date: '2026-12-29' }, 'c1'), log);
  assert.deepEqual(await api.updateFoodLog(5, { food_id: 1, quantity_grams: 150, meal_type: 'lunch', log_date: '2026-12-29' }, 'c2'), log);
  assert.equal(await api.deleteFoodLog(5, 'c3'), null);

  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/food-logs?date=2026-12-29&meal_type=breakfast'],
    ['POST', '/food-logs'],
    ['PUT', '/food-logs/5'],
    ['DELETE', '/food-logs/5'],
  ]);
  assert.deepEqual(calls[1].options, { headers: { 'X-CSRF-Token': 'c1' } });
  assert.deepEqual(calls[2].options, { headers: { 'X-CSRF-Token': 'c2' } });
  assert.deepEqual(calls[3].options, { headers: { 'X-CSRF-Token': 'c3' } });
});
