import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaterService } from '../src/waterApi.js';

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

test('water logs CRUD uses /water-logs endpoints and CSRF headers for mutations', async () => {
  const log = { id: 7, amount_ml: 250, log_date: '2026-12-29' };
  const summary = { total_ml: 250, entry_count: 1 };
  const { calls, client } = makeMockClient(async ({ method }) => {
    if (method === 'GET') return { success: true, data: { logs: [log], summary } };
    if (method === 'DELETE') return { success: true, data: null };
    return { success: true, data: { log } };
  });
  const api = createWaterService(client);

  assert.deepEqual(await api.listWaterLogs({ date: '2026-12-29' }), { logs: [log], summary });
  assert.deepEqual(await api.createWaterLog({ amount_ml: 250, log_date: '2026-12-29' }, 'w1'), log);
  assert.deepEqual(await api.updateWaterLog(7, { amount_ml: 500, log_date: '2026-12-29' }, 'w2'), log);
  assert.equal(await api.deleteWaterLog(7, 'w3'), null);

  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/water-logs?date=2026-12-29'],
    ['POST', '/water-logs'],
    ['PUT', '/water-logs/7'],
    ['DELETE', '/water-logs/7'],
  ]);
  assert.deepEqual(calls[1].options, { headers: { 'X-CSRF-Token': 'w1' } });
  assert.deepEqual(calls[2].options, { headers: { 'X-CSRF-Token': 'w2' } });
  assert.deepEqual(calls[3].options, { headers: { 'X-CSRF-Token': 'w3' } });
});
