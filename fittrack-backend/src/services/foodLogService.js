import { AppError } from '../utils/appError.js';
import { calculateCalories, MAX_TOTAL_CALORIES, roundCalories } from '../utils/calories.js';
import { findFoodById } from './foodService.js';

const FOOD_LOG_SELECT = `
  SELECT
    id,
    food_id,
    food_name_snapshot,
    meal_type,
    quantity_grams,
    total_calories,
    DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
    created_at,
    updated_at
  FROM food_logs
`;

function toFoodLogResponse(row) {
  return {
    id: row.id,
    food_id: row.food_id,
    food_name: row.food_name_snapshot,
    meal_type: row.meal_type,
    quantity_grams: Number(row.quantity_grams),
    total_calories: Number(row.total_calories),
    log_date: row.log_date,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function buildSummary(logs) {
  const meals = {
    breakfast: 0,
    lunch: 0,
    evening_snacks: 0,
    dinner: 0
  };
  let total = 0;

  for (const log of logs) {
    if (log.meal_type in meals) {
      meals[log.meal_type] = roundCalories(meals[log.meal_type] + log.total_calories);
    }
    total = roundCalories(total + log.total_calories);
  }

  return {
    total_calories: total,
    meals
  };
}

async function getFoodLogRow(pool, userId, logId) {
  const [rows] = await pool.execute(
    `${FOOD_LOG_SELECT} WHERE id = ? AND user_id = ? LIMIT 1`,
    [logId, userId]
  );
  return rows[0] ?? null;
}

function computeCheckedCalories(caloriesPer100g, quantityGrams) {
  const totalCalories = calculateCalories(caloriesPer100g, quantityGrams);
  if (!Number.isFinite(totalCalories) || totalCalories < 0 || totalCalories > MAX_TOTAL_CALORIES) {
    throw new AppError(400, 'Calculated calories exceed the supported maximum');
  }
  return totalCalories;
}

export async function listFoodLogs(pool, userId, { date, mealType } = {}) {
  const conditions = ['user_id = ?'];
  const params = [userId];

  if (date) {
    conditions.push('log_date = ?');
    params.push(date);
  }

  if (mealType) {
    conditions.push('meal_type = ?');
    params.push(mealType);
  }

  const [rows] = await pool.execute(
    `${FOOD_LOG_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY log_date DESC, id DESC`,
    params
  );

  const logs = rows.map(toFoodLogResponse);
  return {
    logs,
    summary: buildSummary(logs)
  };
}

export async function createFoodLog(pool, userId, { food_id, quantity_grams, meal_type, log_date }) {
  const food = await findFoodById(pool, food_id);
  if (!food) {
    throw new AppError(404, 'Food not found');
  }

  const totalCalories = computeCheckedCalories(food.calories_per_100g, quantity_grams);

  const [result] = await pool.execute(
    `INSERT INTO food_logs (
       user_id, food_id, food_name_snapshot, meal_type, quantity_grams, total_calories, log_date
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, food.id, food.food_name, meal_type, quantity_grams, totalCalories, log_date]
  );

  const row = await getFoodLogRow(pool, userId, result.insertId);
  return toFoodLogResponse(row);
}

export async function updateFoodLog(pool, userId, logId, { food_id, quantity_grams, meal_type, log_date }) {
  const existing = await getFoodLogRow(pool, userId, logId);
  if (!existing) {
    throw new AppError(404, 'Food log not found');
  }

  const food = await findFoodById(pool, food_id);
  if (!food) {
    throw new AppError(404, 'Food not found');
  }

  const totalCalories = computeCheckedCalories(food.calories_per_100g, quantity_grams);

  const [result] = await pool.execute(
    `UPDATE food_logs
     SET food_id = ?, food_name_snapshot = ?, meal_type = ?, quantity_grams = ?, total_calories = ?, log_date = ?
     WHERE id = ? AND user_id = ?`,
    [food.id, food.food_name, meal_type, quantity_grams, totalCalories, log_date, logId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Food log not found');
  }

  const row = await getFoodLogRow(pool, userId, logId);
  return toFoodLogResponse(row);
}

export async function deleteFoodLog(pool, userId, logId) {
  const [result] = await pool.execute(
    'DELETE FROM food_logs WHERE id = ? AND user_id = ?',
    [logId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Food log not found');
  }
}
