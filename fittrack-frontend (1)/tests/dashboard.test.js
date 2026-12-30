import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboardService } from '../src/dashboardApi.js';

test('getDashboard calls /dashboard with optional date query and returns data payload', async () => {
  const calls = [];
  const sample = {
    date: '2026-12-29',
    calories: { target: 2000, consumed: 500, remaining: 1500 },
    water: { total_ml: 750, entry_count: 2 },
    workouts: { total_duration_minutes: 30, session_count: 1 },
  };
  const api = createDashboardService({
    get: async (path) => {
      calls.push(path);
      return { success: true, data: sample };
    },
  });

  assert.deepEqual(await api.getDashboard(), sample);
  assert.deepEqual(await api.getDashboard('2026-12-29'), sample);
  assert.deepEqual(calls, ['/dashboard', '/dashboard?date=2026-12-29']);
});
