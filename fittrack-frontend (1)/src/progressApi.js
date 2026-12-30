import { apiClient } from './api.js';

export function createProgressService(client = apiClient) {
  return {
    async getProgress({ startDate, endDate } = {}) {
      const params = new URLSearchParams();
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);
      const query = params.toString() ? `?${params.toString()}` : '';
      const response = await client.get(`/progress${query}`);
      return response?.data ?? null;
    },
  };
}

export function buildProgressView(progress) {
  const daily = Array.isArray(progress?.daily) ? progress.daily : [];
  const weightHistory = Array.isArray(progress?.weight_history) ? progress.weight_history : [];

  const weightByDate = new Map();
  for (const row of weightHistory) {
    weightByDate.set(row.recorded_date, Number(row.weight_kg));
  }

  const rows = daily.map((d) => {
    const calories = Number(d.calories ?? 0);
    const waterMl = Number(d.water_ml ?? 0);
    const waterL = Math.round((waterMl / 1000) * 1000) / 1000;
    const workout = Number(d.workout_duration_minutes ?? 0);
    const sessions = Number(d.workout_sessions ?? 0);
    const weight = weightByDate.has(d.date) ? weightByDate.get(d.date) : null;
    return {
      date: d.date,
      label: new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      calories,
      hasFood: calories > 0,
      water: waterL,
      waterMl,
      hasWater: waterMl > 0,
      workout,
      sessions,
      weight,
    };
  });

  const foodDays = rows.filter((d) => d.hasFood);
  const waterDays = rows.filter((d) => d.hasWater);
  const activeWorkoutDays = rows.filter((d) => d.workout > 0).length;

  return {
    rows,
    chartPoints: rows.map((d) => ({ ...d, calories: d.hasFood ? d.calories : null })),
    avgCalories: foodDays.length ? Math.round(foodDays.reduce((s, d) => s + d.calories, 0) / foodDays.length) : null,
    loggedFoodDays: foodDays.length,
    avgWaterL: waterDays.length ? Math.round((waterDays.reduce((s, d) => s + d.water, 0) / waterDays.length) * 10) / 10 : null,
    loggedWaterDays: waterDays.length,
    activeWorkoutDays,
    totalDays: rows.length,
    hasAnyData: foodDays.length > 0 || waterDays.length > 0 || activeWorkoutDays > 0 || weightHistory.length > 0,
    weightHistory,
  };
}

export const progressApi = createProgressService(apiClient);
