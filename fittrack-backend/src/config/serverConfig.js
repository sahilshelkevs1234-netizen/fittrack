import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const defaultEnvFile = fileURLToPath(new URL('../../.env', import.meta.url));

export function loadEnvironment({ env = process.env, envFile = defaultEnvFile } = {}) {
  const result = dotenv.config({ path: envFile, processEnv: env, quiet: true });
  if (result.error && result.error.code !== 'ENOENT') throw result.error;
  return env;
}

export function loadServerConfig(options = {}) {
  const env = loadEnvironment(options);
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  const host = (env.HOST || '0.0.0.0').trim() || '0.0.0.0';

  return { port, host, nodeEnv: env.NODE_ENV || 'development' };
}
