import { AppError } from '../utils/appError.js';

const GOAL_SELECT = `
  SELECT
    id,
    goal_type,
    target_weight_kg,
    DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
    is_active,
    created_at,
    updated_at
  FROM fitness_goals
`;

function toGoalResponse(row) {
  return {
    id: row.id,
    goal_type: row.goal_type,
    target_weight: row.target_weight_kg === null ? null : Number(row.target_weight_kg),
    start_date: row.start_date,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function getGoalRow(executor, userId, goalId) {
  const [rows] = await executor.execute(
    `${GOAL_SELECT} WHERE id = ? AND user_id = ? LIMIT 1`,
    [goalId, userId]
  );
  return rows[0] ?? null;
}

export async function listGoalsByUser(pool, userId) {
  const [rows] = await pool.execute(
    `${GOAL_SELECT} WHERE user_id = ? ORDER BY is_active DESC, start_date DESC, id DESC`,
    [userId]
  );
  return rows.map(toGoalResponse);
}

export async function createGoal(pool, userId, { goal_type, target_weight = null, start_date }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Serialize active-goal changes per user to prevent multiple active goals.
    await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
    await connection.execute(
      'UPDATE fitness_goals SET is_active = FALSE WHERE user_id = ? AND is_active = TRUE',
      [userId]
    );
    const [result] = await connection.execute(
      `INSERT INTO fitness_goals (user_id, goal_type, target_weight_kg, start_date, is_active)
       VALUES (?, ?, ?, ?, TRUE)`,
      [userId, goal_type, target_weight, start_date]
    );
    const row = await getGoalRow(connection, userId, result.insertId);
    await connection.commit();
    return toGoalResponse(row);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateGoal(pool, userId, goalId, { goal_type, target_weight = null, start_date }) {
  const [result] = await pool.execute(
    `UPDATE fitness_goals
     SET goal_type = ?, target_weight_kg = ?, start_date = ?
     WHERE id = ? AND user_id = ?`,
    [goal_type, target_weight, start_date, goalId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Goal not found');
  }

  const row = await getGoalRow(pool, userId, goalId);
  return toGoalResponse(row);
}

export async function setGoalActivation(pool, userId, goalId, isActive) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
    const [existing] = await connection.execute(
      'SELECT id FROM fitness_goals WHERE id = ? AND user_id = ? FOR UPDATE',
      [goalId, userId]
    );
    if (existing.length === 0) {
      throw new AppError(404, 'Goal not found');
    }

    if (isActive) {
      await connection.execute(
        'UPDATE fitness_goals SET is_active = FALSE WHERE user_id = ? AND is_active = TRUE',
        [userId]
      );
    }

    await connection.execute(
      'UPDATE fitness_goals SET is_active = ? WHERE id = ? AND user_id = ?',
      [isActive, goalId, userId]
    );

    const row = await getGoalRow(connection, userId, goalId);
    await connection.commit();
    return toGoalResponse(row);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteGoal(pool, userId, goalId) {
  const [result] = await pool.execute(
    'DELETE FROM fitness_goals WHERE id = ? AND user_id = ?',
    [goalId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Goal not found');
  }
}
