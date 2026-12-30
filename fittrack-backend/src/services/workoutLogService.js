import { AppError } from '../utils/appError.js';
import { findWorkoutById } from './workoutService.js';

const WORKOUT_LOG_SELECT = `
  SELECT
    id,
    workout_id,
    workout_name_snapshot,
    activity_type,
    duration_minutes,
    DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
    created_at,
    updated_at
  FROM workout_logs
`;

function toWorkoutLogResponse(row) {
  return {
    id: row.id,
    workout_id: row.workout_id,
    workout_name: row.workout_name_snapshot,
    activity_type: row.activity_type,
    duration_minutes: Number(row.duration_minutes),
    log_date: row.log_date,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function getWorkoutLogRow(pool, userId, logId) {
  const [rows] = await pool.execute(
    `${WORKOUT_LOG_SELECT} WHERE id = ? AND user_id = ? LIMIT 1`,
    [logId, userId]
  );
  return rows[0] ?? null;
}

export async function listWorkoutLogs(pool, userId, { date } = {}) {
  const conditions = ['user_id = ?'];
  const params = [userId];

  if (date) {
    conditions.push('log_date = ?');
    params.push(date);
  }

  const [rows] = await pool.execute(
    `${WORKOUT_LOG_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY log_date DESC, id DESC`,
    params
  );

  const logs = rows.map(toWorkoutLogResponse);
  const totalDurationMinutes = logs.reduce((sum, log) => sum + log.duration_minutes, 0);

  return {
    logs,
    summary: {
      total_duration_minutes: totalDurationMinutes,
      session_count: logs.length
    }
  };
}

export async function createWorkoutLog(pool, userId, { workout_id, duration_minutes, log_date }) {
  const workout = await findWorkoutById(pool, workout_id);
  if (!workout) {
    throw new AppError(404, 'Workout not found');
  }

  const [result] = await pool.execute(
    `INSERT INTO workout_logs (
       user_id, workout_id, workout_name_snapshot, activity_type, duration_minutes, log_date
     ) VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, workout.id, workout.workout_name, workout.activity_type, duration_minutes, log_date]
  );

  const row = await getWorkoutLogRow(pool, userId, result.insertId);
  return toWorkoutLogResponse(row);
}

export async function updateWorkoutLog(pool, userId, logId, { workout_id, duration_minutes, log_date }) {
  const existing = await getWorkoutLogRow(pool, userId, logId);
  if (!existing) {
    throw new AppError(404, 'Workout log not found');
  }

  const workout = await findWorkoutById(pool, workout_id);
  if (!workout) {
    throw new AppError(404, 'Workout not found');
  }

  const [result] = await pool.execute(
    `UPDATE workout_logs
     SET workout_id = ?, workout_name_snapshot = ?, activity_type = ?, duration_minutes = ?, log_date = ?
     WHERE id = ? AND user_id = ?`,
    [workout.id, workout.workout_name, workout.activity_type, duration_minutes, log_date, logId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Workout log not found');
  }

  const row = await getWorkoutLogRow(pool, userId, logId);
  return toWorkoutLogResponse(row);
}

export async function deleteWorkoutLog(pool, userId, logId) {
  const [result] = await pool.execute(
    'DELETE FROM workout_logs WHERE id = ? AND user_id = ?',
    [logId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Workout log not found');
  }
}
