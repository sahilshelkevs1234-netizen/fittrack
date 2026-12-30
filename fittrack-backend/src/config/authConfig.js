import { loadEnvironment } from './serverConfig.js';

function parseInteger(value, fallback, name, minimum, maximum) {
  const number = value == null || value === '' ? fallback : Number(value);
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`);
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

function parseOrigin(value, fallback) {
  const raw = value == null || String(value).trim() === '' ? fallback : String(value).trim();
  if (raw === '*') {
    throw new Error('FRONTEND_ORIGIN cannot be a wildcard (*).');
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('FRONTEND_ORIGIN must be a valid URL origin.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('FRONTEND_ORIGIN must use http or https.');
  }
  return parsed.origin;
}

function parseCookieName(value, fallback) {
  const name = value == null || value === '' ? fallback : String(value).trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(name)) {
    throw new Error('SESSION_COOKIE_NAME must contain 1 to 64 letters, digits, underscores or hyphens.');
  }
  return name;
}

function parseSameSite(value, cookieSecure) {
  const raw = value == null || value === '' ? 'lax' : String(value).trim().toLowerCase();
  if (!['lax', 'none', 'strict'].includes(raw)) {
    throw new Error('COOKIE_SAME_SITE must be lax, none or strict.');
  }
  if (raw === 'none' && !cookieSecure) {
    throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.');
  }
  return raw;
}

export function readAuthConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const sessionTtlHours = parseInteger(env.SESSION_TTL_HOURS, 24, 'SESSION_TTL_HOURS', 1, 720);
  const cookieName = parseCookieName(env.SESSION_COOKIE_NAME, 'fittrack_session');
  const cookieSecure = parseBoolean(env.COOKIE_SECURE, nodeEnv === 'production', 'COOKIE_SECURE');
  const cookieSameSite = parseSameSite(env.COOKIE_SAME_SITE, cookieSecure);
  const frontendOrigin = parseOrigin(env.FRONTEND_ORIGIN || env.CORS_ORIGIN, 'http://localhost:5173');
  const bcryptRounds = parseInteger(env.BCRYPT_ROUNDS, 12, 'BCRYPT_ROUNDS', 4, 15);

  return {
    nodeEnv,
    sessionTtlHours,
    sessionTtlMs: sessionTtlHours * 60 * 60 * 1000,
    cookieName,
    cookieSecure,
    cookieSameSite,
    frontendOrigin,
    bcryptRounds
  };
}

export function loadAuthConfig(options = {}) {
  return readAuthConfig(loadEnvironment(options));
}
