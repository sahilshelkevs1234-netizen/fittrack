import { estimateDailyCalorieTarget, roundCalories } from '../utils/calories.js';
import { getProfileByUserId } from './profileService.js';

function toActiveGoalResponse(row) {
  if (!row) return null;
  return {
    id: row.id,
    goal_type: row.goal_type,
    target_weight: row.target_weight_kg === null ? null : Number(row.target_weight_kg),
    start_date: row.start_date,
    is_active: Boolean(row.is_active)
  };
}

export async function getDashboardSummary(pool, user, date) {
  const userId = user.id;

  const [profile, [goalRows], [foodRows], [waterRows], [workoutRows]] = await Promise.all([
    getProfileByUserId(pool, userId),
    pool.execute(
      `SELECT id, goal_type, target_weight_kg, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, is_active
       FROM fitness_goals
       WHERE user_id = ? AND is_active = TRUE
       ORDER BY start_date DESC, id DESC
       LIMIT 1`,
      [userId]
    ),
    pool.execute(
      'SELECT COALESCE(SUM(total_calories), 0) AS consumed_calories FROM food_logs WHERE user_id = ? AND log_date = ?',
      [userId, date]
    ),
    pool.execute(
      'SELECT COALESCE(SUM(amount_ml), 0) AS total_ml, COUNT(*) AS entry_count FROM water_logs WHERE user_id = ? AND log_date = ?',
      [userId, date]
    ),
    pool.execute(
      'SELECT COALESCE(SUM(duration_minutes), 0) AS total_duration_minutes, COUNT(*) AS session_count FROM workout_logs WHERE user_id = ? AND log_date = ?',
      [userId, date]
    )
  ]);

  const activeGoal = toActiveGoalResponse(goalRows[0]);
  const consumedCalories = roundCalories(foodRows[0].consumed_calories);
  const targetCalories = estimateDailyCalorieTarget(profile, activeGoal);
  const remainingCalories = targetCalories === null
    ? null
    : roundCalories(targetCalories - consumedCalories);

  return {
    date,
    user: {
      id: user.id,
      name: user.name,
      email: user.email
    },
    profile,
    active_goal: activeGoal,
    calories: {
      target: targetCalories,
      consumed: consumedCalories,
      remaining: remainingCalories
    },
    water: {
      total_ml: Number(waterRows[0].total_ml),
      entry_count: Number(waterRows[0].entry_count)
    },
    workouts: {
      total_duration_minutes: Number(workoutRows[0].total_duration_minutes),
      session_count: Number(workoutRows[0].session_count)
    }
  };
}
