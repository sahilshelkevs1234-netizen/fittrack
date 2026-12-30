import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkoutService } from '../src/workoutApi.js';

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

test('listWorkouts supports optional search and activity_type filters', async () => {
  const workouts = [{ id: 1, workout_name: 'Running', activity_type: 'Cardio' }];
  const { calls, client } = makeMockClient(async () => ({ success: true, data: { workouts } }));
  const api = createWorkoutService(client);

  assert.deepEqual(await api.listWorkouts(), workouts);
  assert.deepEqual(await api.listWorkouts({ search: ' run ', activityType: 'Cardio' }), workouts);
  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/workouts'],
    ['GET', '/workouts?search=run&activity_type=Cardio'],
  ]);
});

test('workout logs CRUD uses /workout-logs endpoints and CSRF headers for mutations', async () => {
  const log = { id: 9, workout_id: 1, workout_name: 'Running', activity_type: 'Cardio', duration_minutes: 30, log_date: '2026-12-29' };
  const summary = { total_duration_minutes: 30, session_count: 1 };
  const { calls, client } = makeMockClient(async ({ method }) => {
    if (method === 'GET') return { success: true, data: { logs: [log], summary } };
    if (method === 'DELETE') return { success: true, data: null };
    return { success: true, data: { log } };
  });
  const api = createWorkoutService(client);

  assert.deepEqual(await api.listWorkoutLogs({ date: '2026-12-29' }), { logs: [log], summary });
  assert.deepEqual(await api.createWorkoutLog({ workout_id: 1, duration_minutes: 30, log_date: '2026-12-29' }, 'k1'), log);
  assert.deepEqual(await api.updateWorkoutLog(9, { workout_id: 1, duration_minutes: 45, log_date: '2026-12-29' }, 'k2'), log);
  assert.equal(await api.deleteWorkoutLog(9, 'k3'), null);

  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/workout-logs?date=2026-12-29'],
    ['POST', '/workout-logs'],
    ['PUT', '/workout-logs/9'],
    ['DELETE', '/workout-logs/9'],
  ]);
  assert.deepEqual(calls[1].options, { headers: { 'X-CSRF-Token': 'k1' } });
  assert.deepEqual(calls[2].options, { headers: { 'X-CSRF-Token': 'k2' } });
  assert.deepEqual(calls[3].options, { headers: { 'X-CSRF-Token': 'k3' } });
});
