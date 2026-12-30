import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfileGoalsService,
  toApiActivity,
  fromApiActivity,
  toApiGoalType,
  fromApiGoalType,
} from '../src/profileGoalsApi.js';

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

test('activity level and goal type enum mappings round-trip correctly', () => {
  assert.equal(toApiActivity('Moderately active'), 'moderately_active');
  assert.equal(fromApiActivity('lightly_active'), 'Lightly active');
  assert.equal(toApiGoalType('Weight Loss'), 'weight_loss');
  assert.equal(fromApiGoalType('weight_gain'), 'Weight Gain');
});

test('getProfile and upsertProfile use /profile with X-CSRF-Token on PUT', async () => {
  const profile = { id: 1, age: 29, gender: 'Male', height: 175, weight: 75, activity_level: 'moderately_active' };
  const { calls, client } = makeMockClient(async () => ({ success: true, data: { profile } }));
  const api = createProfileGoalsService(client);

  assert.deepEqual(await api.getProfile(), profile);
  assert.deepEqual(await api.upsertProfile(profile, 'csrf-p'), profile);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].path, '/profile');
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[1].path, '/profile');
  assert.deepEqual(calls[1].options, { headers: { 'X-CSRF-Token': 'csrf-p' } });
});

test('goals CRUD uses /goals endpoints and CSRF headers for mutations', async () => {
  const goal = { id: 10, goal_type: 'weight_loss', target_weight: 70, start_date: '2026-12-29', is_active: true };
  const { calls, client } = makeMockClient(async ({ method }) => {
    if (method === 'GET') return { success: true, data: { goals: [goal] } };
    if (method === 'DELETE') return { success: true, data: null };
    return { success: true, data: { goal } };
  });
  const api = createProfileGoalsService(client);

  assert.deepEqual(await api.listGoals(), [goal]);
  assert.deepEqual(await api.createGoal({ goal_type: 'weight_loss', target_weight: 70, start_date: '2026-12-29' }, 't1'), goal);
  assert.deepEqual(await api.updateGoal(10, { goal_type: 'weight_maintenance', target_weight: null, start_date: '2026-12-29' }, 't2'), goal);
  assert.deepEqual(await api.setGoalActivation(10, true, 't3'), goal);
  assert.equal(await api.deleteGoal(10, 't4'), null);

  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/goals'],
    ['POST', '/goals'],
    ['PUT', '/goals/10'],
    ['PATCH', '/goals/10/activate'],
    ['DELETE', '/goals/10'],
  ]);
  assert.deepEqual(calls[1].options, { headers: { 'X-CSRF-Token': 't1' } });
  assert.deepEqual(calls[2].options, { headers: { 'X-CSRF-Token': 't2' } });
  assert.deepEqual(calls[3].body, { is_active: true });
  assert.deepEqual(calls[3].options, { headers: { 'X-CSRF-Token': 't3' } });
  assert.deepEqual(calls[4].options, { headers: { 'X-CSRF-Token': 't4' } });
});
