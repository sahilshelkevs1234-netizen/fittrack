import { generateToken, hashToken } from '../utils/crypto.js';

export async function createSession(pool, userId, sessionTtlHours) {
  const sessionToken = generateToken(32);
  const csrfToken = generateToken(32);
  const tokenHash = hashToken(sessionToken);
  const csrfTokenHash = hashToken(csrfToken);

  const [result] = await pool.execute(
    `INSERT INTO sessions (user_id, token_hash, csrf_token_hash, expires_at, last_used_at)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? HOUR), UTC_TIMESTAMP())`,
    [userId, tokenHash, csrfTokenHash, sessionTtlHours]
  );

  return {
    id: result.insertId,
    sessionToken,
    csrfToken
  };
}

export async function findActiveSessionByToken(pool, sessionToken) {
  const tokenHash = hashToken(sessionToken);
  const [rows] = await pool.execute(
    `SELECT
       s.id AS session_id,
       s.csrf_token_hash,
       s.expires_at,
       u.id AS user_id,
       u.name,
       u.email,
       u.created_at,
       u.updated_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()
     LIMIT 1`,
    [tokenHash]
  );

  const row = rows[0];
  if (!row) return null;

  await pool.execute(
    'UPDATE sessions SET last_used_at = UTC_TIMESTAMP() WHERE id = ?',
    [row.session_id]
  );

  return {
    session: {
      id: row.session_id,
      csrfTokenHash: row.csrf_token_hash,
      expiresAt: row.expires_at
    },
    user: {
      id: row.user_id,
      name: row.name,
      email: row.email,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  };
}

export async function rotateCsrfToken(pool, sessionId) {
  const csrfToken = generateToken(32);
  const csrfTokenHash = hashToken(csrfToken);

  await pool.execute(
    'UPDATE sessions SET csrf_token_hash = ?, last_used_at = UTC_TIMESTAMP() WHERE id = ?',
    [csrfTokenHash, sessionId]
  );

  return { csrfToken };
}

export async function deleteSessionById(pool, sessionId) {
  const [result] = await pool.execute('DELETE FROM sessions WHERE id = ?', [sessionId]);
  return result.affectedRows > 0;
}
