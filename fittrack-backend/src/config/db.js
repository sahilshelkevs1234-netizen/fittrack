import mysql from 'mysql2/promise';
import { loadEnvironment } from './serverConfig.js';

function integerSetting(value, fallback, name, maximum) {
  const number = value == null || value === '' ? fallback : Number(value);
  if (!Number.isInteger(number) || number < 1 || number > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}.`);
  }
  return number;
}

export function validateDatabaseName(name, label = 'DB_NAME') {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_]{1,64}$/.test(name)) {
    throw new Error(`${label} must contain 1 to 64 letters, digits or underscores.`);
  }
  return name;
}

export function readDatabaseConfig(env = process.env) {
  for (const key of ['DB_HOST', 'DB_USER', 'DB_NAME']) {
    if (!env[key]?.trim()) throw new Error(`${key} is required.`);
  }
  return {
    host: env.DB_HOST.trim(),
    port: integerSetting(env.DB_PORT, 3306, 'DB_PORT', 65535),
    user: env.DB_USER.trim(),
    password: env.DB_PASSWORD ?? '',
    database: validateDatabaseName(env.DB_NAME.trim()),
    connectionLimit: integerSetting(env.DB_CONNECTION_LIMIT, 10, 'DB_CONNECTION_LIMIT', 100)
  };
}

export function loadDatabaseConfig() {
  return readDatabaseConfig(loadEnvironment());
}

let pool;

export function getPool() {
  if (!pool) pool = mysql.createPool(loadDatabaseConfig());
  return pool;
}

export async function checkDatabase(databasePool = getPool()) {
  try {
    await databasePool.query('SELECT 1 AS connected');
  } catch (error) {
    throw new Error('Unable to connect to MySQL. Check the database settings and server availability.', { cause: error });
  }
}

export async function closePool() {
  if (!pool) return;
  const current = pool;
  pool = undefined;
  await current.end();
}
