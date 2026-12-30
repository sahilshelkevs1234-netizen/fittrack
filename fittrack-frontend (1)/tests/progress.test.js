import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgressService, buildProgressView } from '../src/progressApi.js';

test('getProgress calls /progress with optional start_date and end_date params', async () => {
  const calls = [];
  const sample = { range: { start_date: '2026-12-23', end_date: '2026-12-29', days: 7 }, daily: [], weight_history: [] };
  const api = createProgressService({
    get: async (path) => {
      calls.push(path);
      return { success: true, data: sample };
    },
  });

  assert.deepEqual(await api.getProgress(), sample);
  assert.deepEqual(await api.getProgress({ startDate: '2026-12-23', endDate: '2026-12-29' }), sample);
  assert.deepEqual(calls, ['/progress', '/progress?start_date=2026-12-23&end_date=2026-12-29']);
});

test('buildProgressView aggregates averages, keeps unlogged days null on chart, and maps weight history', () => {
  const view = buildProgressView({
    daily: [
      { date: '2026-12-28', calories: 1800, water_ml: 2500, workout_duration_minutes: 30, workout_sessions: 1 },
      { date: '2026-12-29', calories: 0, water_ml: 0, workout_duration_minutes: 0, workout_sessions: 0 },
    ],
    weight_history: [{ id: 1, weight_kg: 75.2, recorded_date: '2026-12-28' }],
  });

  assert.equal(view.avgCalories, 1800);
  assert.equal(view.loggedFoodDays, 1);
  assert.equal(view.avgWaterL, 2.5);
  assert.equal(view.loggedWaterDays, 1);
  assert.equal(view.activeWorkoutDays, 1);
  assert.equal(view.totalDays, 2);
  assert.equal(view.hasAnyData, true);
  assert.equal(view.chartPoints[0].weight, 75.2);
  assert.equal(view.chartPoints[1].calories, null);
});

test('buildProgressView handles empty response honestly', () => {
  const view = buildProgressView(null);
  assert.equal(view.avgCalories, null);
  assert.equal(view.avgWaterL, null);
  assert.equal(view.activeWorkoutDays, 0);
  assert.equal(view.hasAnyData, false);
  assert.deepEqual(view.rows, []);
});
