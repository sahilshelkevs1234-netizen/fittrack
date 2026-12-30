import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadServerConfig } from '../src/config/serverConfig.js';

const fixture = fileURLToPath(new URL('./fixtures/test.env', import.meta.url));
const missingFile = fileURLToPath(new URL('./fixtures/missing.env', import.meta.url));

test('missing optional configuration uses defaults', () => {
  assert.deepEqual(loadServerConfig({ env: {}, envFile: missingFile }), {
    port: 5000,
    host: '0.0.0.0',
    nodeEnv: 'development'
  });
});

test('environment file values are loaded', () => {
  assert.deepEqual(loadServerConfig({ env: {}, envFile: fixture }), {
    port: 5123,
    host: '0.0.0.0',
    nodeEnv: 'test'
  });
});

test('existing environment values take precedence', () => {
  assert.deepEqual(loadServerConfig({ env: { PORT: '5100', HOST: '127.0.0.1' }, envFile: fixture }), {
    port: 5100,
    host: '127.0.0.1',
    nodeEnv: 'test'
  });
});
