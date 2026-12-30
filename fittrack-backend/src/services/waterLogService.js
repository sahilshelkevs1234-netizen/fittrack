import { AppError } from '../utils/appError.js';

const WATER_LOG_SELECT = `
  SELECT
    id,
    amount_ml,
    DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
    created_at
  FROM water_logs
`;

function toWaterLogResponse(row) {
  return {
    id: row.id,
    amount_ml: Number(row.amount_ml),
    log_date: row.log_date,
    created_at: row.created_at
  };
}

async function getWaterLogRow(pool, userId, logId) {
  const [rows] = await pool.execute(
    `${WATER_LOG_SELECT} WHERE id = ? AND user_id = ? LIMIT 1`,
    [logId, userId]
  );
  return rows[0] ?? null;
}

export async function listWaterLogs(pool, userId, { date } = {}) {
  const conditions = ['user_id = ?'];
  const params = [userId];

  if (date) {
    conditions.push('log_date = ?');
    params.push(date);
  }

  const [rows] = await pool.execute(
    `${WATER_LOG_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY log_date DESC, id DESC`,
    params
  );

  const logs = rows.map(toWaterLogResponse);
  const totalMl = logs.reduce((sum, log) => sum + log.amount_ml, 0);

  return {
    logs,
    summary: {
      total_ml: totalMl,
      entry_count: logs.length
    }
  };
}

export async function createWaterLog(pool, userId, { amount_ml, log_date }) {
  const [result] = await pool.execute(
    'INSERT INTO water_logs (user_id, amount_ml, log_date) VALUES (?, ?, ?)',
    [userId, amount_ml, log_date]
  );

  const row = await getWaterLogRow(pool, userId, result.insertId);
  return toWaterLogResponse(row);
}

export async function updateWaterLog(pool, userId, logId, { amount_ml, log_date }) {
  const [result] = await pool.execute(
    'UPDATE water_logs SET amount_ml = ?, log_date = ? WHERE id = ? AND user_id = ?',
    [amount_ml, log_date, logId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Water log not found');
  }

  const row = await getWaterLogRow(pool, userId, logId);
  return toWaterLogResponse(row);
}

export async function deleteWaterLog(pool, userId, logId) {
  const [result] = await pool.execute(
    'DELETE FROM water_logs WHERE id = ? AND user_id = ?',
    [logId, userId]
  );

  if (result.affectedRows === 0) {
    throw new AppError(404, 'Water log not found');
  }
}
