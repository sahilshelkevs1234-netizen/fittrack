import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDatabase, readDatabaseConfig } from '../src/config/db.js';
import { testDatabaseConfig } from '../integration/testDatabase.js';

const env = { DB_HOST: 'localhost', DB_USER: 'example', DB_NAME: 'fittrack_db' };

test('database settings use defaults for optional values', () => {
  assert.deepEqual(readDatabaseConfig(env), {
    host: 'localhost', port: 3306, user: 'example', password: '',
    database: 'fittrack_db', connectionLimit: 10
  });
});

test('database settings reject missing and invalid values', () => {
  for (const key of ['DB_HOST', 'DB_USER', 'DB_NAME']) {
    assert.throws(() => readDatabaseConfig({ ...env, [key]: '' }), new RegExp(key));
  }
  for (const changes of [
    { DB_PORT: '0' }, { DB_PORT: 'abc' }, { DB_PORT: '65536' },
    { DB_CONNECTION_LIMIT: '-1' }, { DB_CONNECTION_LIMIT: '101' },
    { DB_NAME: 'invalid-name' }
  ]) {
    assert.throws(() => readDatabaseConfig({ ...env, ...changes }));
  }
});

test('database settings support DATABASE_URL and SSL options', () => {
  const fromUrl = readDatabaseConfig({
    DATABASE_URL: 'mysql://cloud_user:s3cr%40t@db.example.com:25060/fittrack_db?ssl-mode=REQUIRED',
    DB_CONNECTION_LIMIT: '15'
  });
  assert.deepEqual(fromUrl, {
    host: 'db.example.com',
    port: 25060,
    user: 'cloud_user',
    password: 's3cr@t',
    database: 'fittrack_db',
    connectionLimit: 15,
    ssl: { rejectUnauthorized: true }
  });

  const withCustomSsl = readDatabaseConfig({
    ...env,
    DB_SSL: 'true',
    DB_SSL_REJECT_UNAUTHORIZED: 'false'
  });
  assert.deepEqual(withCustomSsl.ssl, { rejectUnauthorized: false });

  assert.throws(() => readDatabaseConfig({ DATABASE_URL: 'postgres://u:p@host:5432/db' }));
  assert.throws(() => readDatabaseConfig({ ...env, DB_SSL: 'maybe' }));
});

test('connection errors have an understandable message', async () => {
  const failure = new Error('Connection unavailable');
  await assert.rejects(
    checkDatabase({ query: async () => { throw failure; } }),
    error => error.message.includes('Unable to connect to MySQL') && error.cause === failure
  );
});

test('integration configuration cannot select the development database', () => {
  const config = readDatabaseConfig(env);
  assert.equal(testDatabaseConfig(config).database, 'fittrack_test_db');
  assert.throws(() => testDatabaseConfig(config, 'fittrack_db'));
  assert.throws(() => testDatabaseConfig({ ...config, database: 'FITTRACK_TEST_DB' }));
});
