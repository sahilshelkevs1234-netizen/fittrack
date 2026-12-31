import mysql from 'mysql2/promise';
import { loadEnvironment } from './serverConfig.js';

function integerSetting(value, fallback, name, maximum) {
  const number = value == null || value === '' ? fallback : Number(value);
  if (!Number.isInteger(number) || number < 1 || number > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}.`);
  }
  return number;
}

function parseBoolean(value, fallback, name) {
  if (value == null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`${name} must be true or false.`);
}

export function validateDatabaseName(name, label = 'DB_NAME') {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_]{1,64}$/.test(name)) {
    throw new Error(`${label} must contain 1 to 64 letters, digits or underscores.`);
  }
  return name;
}

function parseSslOption(env, urlParams) {
  const urlSslMode = urlParams?.get('ssl-mode') || urlParams?.get('sslmode') || '';
  const urlSsl = urlParams?.get('ssl') || '';
  const sslRequiredByUrl =
    /^required|verify_ca|verify_identity$/i.test(urlSslMode) ||
    /^true|1|required$/i.test(urlSsl);

  const sslEnabled = parseBoolean(env.DB_SSL, sslRequiredByUrl, 'DB_SSL');
  if (!sslEnabled) return undefined;

  const rejectUnauthorized = parseBoolean(
    env.DB_SSL_REJECT_UNAUTHORIZED,
    true,
    'DB_SSL_REJECT_UNAUTHORIZED'
  );
  return { rejectUnauthorized };
}

function readFromDatabaseUrl(rawUrl, env) {
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('DATABASE_URL must be a valid MySQL connection URL.');
  }
  if (!['mysql:', 'mysql2:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must use the mysql:// protocol.');
  }
  const host = parsed.hostname.trim();
  const user = decodeURIComponent(parsed.username || '').trim();
  const password = decodeURIComponent(parsed.password || '');
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, '')).trim();
  if (!host) throw new Error('DATABASE_URL is missing host.');
  if (!user) throw new Error('DATABASE_URL is missing user.');
  if (!database) throw new Error('DATABASE_URL is missing database name.');

  const config = {
    host,
    port: integerSetting(parsed.port || env.DB_PORT, 3306, 'DB_PORT', 65535),
    user,
    password,
    database: validateDatabaseName(database),
    connectionLimit: integerSetting(env.DB_CONNECTION_LIMIT, 10, 'DB_CONNECTION_LIMIT', 100)
  };
  const ssl = parseSslOption(env, parsed.searchParams);
  if (ssl) config.ssl = ssl;
  return config;
}

export function readDatabaseConfig(env = process.env) {
  const databaseUrl = env.DATABASE_URL?.trim() || env.MYSQL_URL?.trim();
  if (databaseUrl) {
    return readFromDatabaseUrl(databaseUrl, env);
  }

  for (const key of ['DB_HOST', 'DB_USER', 'DB_NAME']) {
    if (!env[key]?.trim()) throw new Error(`${key} is required.`);
  }
  const config = {
    host: env.DB_HOST.trim(),
    port: integerSetting(env.DB_PORT, 3306, 'DB_PORT', 65535),
    user: env.DB_USER.trim(),
    password: env.DB_PASSWORD ?? '',
    database: validateDatabaseName(env.DB_NAME.trim()),
    connectionLimit: integerSetting(env.DB_CONNECTION_LIMIT, 10, 'DB_CONNECTION_LIMIT', 100)
  };
  const ssl = parseSslOption(env);
  if (ssl) config.ssl = ssl;
  return config;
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
