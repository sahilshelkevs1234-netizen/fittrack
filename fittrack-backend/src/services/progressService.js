import { AppError } from '../utils/appError.js';
import { roundCalories } from '../utils/calories.js';

const MS_PER_DAY = 86_400_000;
const MAX_RANGE_DAYS = 366;
const DEFAULT_RANGE_DAYS = 7;

function parseUtcDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function formatUtcDate(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function todayUtcString() {
  return new Date().toISOString().slice(0, 10);
}

export function resolveDateRange(startDateParam, endDateParam, today = todayUtcString()) {
  const endDate = endDateParam ?? today;
  const endMs = parseUtcDate(endDate);
  const startDate = startDateParam ?? formatUtcDate(endMs - ((DEFAULT_RANGE_DAYS - 1) * MS_PER_DAY));
  const startMs = parseUtcDate(startDate);

  if (startMs > endMs) {
    throw new AppError(400, 'start_date cannot be later than end_date');
  }

  const days = Math.round((endMs - startMs) / MS_PER_DAY) + 1;
  if (days > MAX_RANGE_DAYS) {
    throw new AppError(400, `Date range cannot exceed ${MAX_RANGE_DAYS} days`);
  }

  return { startDate, endDate, startMs, days };
}

function buildDailySeries(startMs, days, foodRows, waterRows, workoutRows) {
  const foodByDate = new Map(foodRows.map(row => [row.date, roundCalories(row.calories)]));
  const waterByDate = new Map(waterRows.map(row => [row.date, Number(row.water_ml)]));
  const workoutByDate = new Map(
    workoutRows.map(row => [
      row.date,
      {
        duration_minutes: Number(row.duration_minutes),
        session_count: Number(row.session_count)
      }
    ])
  );

  const daily = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = formatUtcDate(startMs + (offset * MS_PER_DAY));
    const workout = workoutByDate.get(date);
    daily.push({
      date,
      calories: foodByDate.get(date) ?? 0,
      water_ml: waterByDate.get(date) ?? 0,
      workout_duration_minutes: workout?.duration_minutes ?? 0,
      workout_sessions: workout?.session_count ?? 0
    });
  }
  return daily;
}

export async function getProgressSummary(pool, userId, { startDate: startParam, endDate: endParam } = {}) {
  const { startDate, endDate, startMs, days } = resolveDateRange(startParam, endParam);

  const [[foodRows], [waterRows], [workoutRows], [weightRows], [goalRows]] = await Promise.all([
    pool.execute(
      `SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS date, COALESCE(SUM(total_calories), 0) AS calories
       FROM food_logs
       WHERE user_id = ? AND log_date BETWEEN ? AND ?
       GROUP BY log_date
       ORDER BY log_date ASC`,
      [userId, startDate, endDate]
    ),
    pool.execute(
      `SELECT DATE_FORMAT(log_date, '%Y-%m-%d') AS date, COALESCE(SUM(amount_ml), 0) AS water_ml
       FROM water_logs
       WHERE user_id = ? AND log_date BETWEEN ? AND ?
       GROUP BY log_date
       ORDER BY log_date ASC`,
      [userId, startDate, endDate]
    ),
    pool.execute(
      `SELECT
         DATE_FORMAT(log_date, '%Y-%m-%d') AS date,
         COALESCE(SUM(duration_minutes), 0) AS duration_minutes,
         COUNT(*) AS session_count
       FROM workout_logs
       WHERE user_id = ? AND log_date BETWEEN ? AND ?
       GROUP BY log_date
       ORDER BY log_date ASC`,
      [userId, startDate, endDate]
    ),
    pool.execute(
      `SELECT id, weight_kg, DATE_FORMAT(recorded_date, '%Y-%m-%d') AS recorded_date
       FROM weight_history
       WHERE user_id = ? AND recorded_date BETWEEN ? AND ?
       ORDER BY recorded_date ASC, id ASC`,
      [userId, startDate, endDate]
    ),
    pool.execute(
      `SELECT id, goal_type, target_weight_kg, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, is_active
       FROM fitness_goals
       WHERE user_id = ? AND is_active = TRUE
       ORDER BY start_date DESC, id DESC
       LIMIT 1`,
      [userId]
    )
  ]);

  const goalRow = goalRows[0];
  return {
    range: {
      start_date: startDate,
      end_date: endDate,
      days
    },
    daily: buildDailySeries(startMs, days, foodRows, waterRows, workoutRows),
    weight_history: weightRows.map(row => ({
      id: row.id,
      weight_kg: Number(row.weight_kg),
      recorded_date: row.recorded_date
    })),
    active_goal: goalRow
      ? {
          id: goalRow.id,
          goal_type: goalRow.goal_type,
          target_weight: goalRow.target_weight_kg === null ? null : Number(goalRow.target_weight_kg),
          start_date: goalRow.start_date,
          is_active: Boolean(goalRow.is_active)
        }
      : null
  };
}
