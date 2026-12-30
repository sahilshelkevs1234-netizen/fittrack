import bcrypt from 'bcryptjs';
import { AppError } from '../utils/appError.js';
import { createSession, deleteSessionById } from './sessionService.js';

const BCRYPT_MAX_BYTES = 72;
let dummyHashPromise;

function getDummyHash(rounds) {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash('fittrack-invalid-password-timing-guard', rounds);
  }
  return dummyHashPromise;
}

function toSafeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function registerUser(pool, { name, email, password }, { bcryptRounds }) {
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    throw new AppError(400, 'Password exceeds the maximum allowed length');
  }

  const passwordHash = await bcrypt.hash(password, bcryptRounds);

  let userId;
  try {
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );
    userId = result.insertId;
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'An account with this email already exists');
    }
    throw error;
  }

  const [rows] = await pool.execute(
    'SELECT id, name, email, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
    [userId]
  );

  return toSafeUser(rows[0]);
}

export async function loginUser(pool, { email, password }, { sessionTtlHours, bcryptRounds }) {
  const [rows] = await pool.execute(
    'SELECT id, name, email, password_hash, created_at, updated_at FROM users WHERE email = ? LIMIT 1',
    [email]
  );

  const userRow = rows[0];
  const passwordWithinLimit = Buffer.byteLength(password, 'utf8') <= BCRYPT_MAX_BYTES;
  const hashToCompare = userRow ? userRow.password_hash : await getDummyHash(bcryptRounds);
  const passwordMatches = passwordWithinLimit
    ? await bcrypt.compare(password, hashToCompare)
    : false;

  if (!userRow || !passwordMatches) {
    throw new AppError(401, 'Invalid email or password');
  }

  const { sessionToken, csrfToken } = await createSession(pool, userRow.id, sessionTtlHours);

  return {
    user: toSafeUser(userRow),
    sessionToken,
    csrfToken
  };
}

export async function logoutSession(pool, sessionId) {
  return deleteSessionById(pool, sessionId);
}
