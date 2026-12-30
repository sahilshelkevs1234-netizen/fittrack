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
