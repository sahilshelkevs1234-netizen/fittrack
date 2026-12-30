import test from 'node:test';
import assert from 'node:assert/strict';
import { apiClient, ApiError, normalizeBaseUrl } from '../src/api.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch({ status = 200, statusText = 'OK', body = '', contentType = 'application/json' } = {}) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText,
      headers: {
        get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null),
      },
      text: async () => body,
    };
  };
  return calls;
}

test('GET sends credentials include and omits body and Content-Type', async () => {
  const calls = mockFetch({ body: JSON.stringify({ ok: true }) });
  const data = await apiClient.get('/health', { baseUrl: 'http://localhost:5000/api/' });

  assert.deepEqual(data, { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://localhost:5000/api/health');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.credentials, 'include');
  assert.equal(calls[0].options.body, undefined);
  assert.equal(calls[0].options.headers['Content-Type'], undefined);
});

test('POST, PUT, PATCH, DELETE send expected methods and JSON bodies', async () => {
  const calls = mockFetch({ body: JSON.stringify({ saved: true }) });
  const baseUrl = 'http://localhost:5000/api';

  await apiClient.post('/items', { name: 'A' }, { baseUrl });
  await apiClient.put('/items/1', { name: 'B' }, { baseUrl });
  await apiClient.patch('/items/1', { name: 'C' }, { baseUrl });
  await apiClient.delete('/items/1', { baseUrl });

  assert.deepEqual(
    calls.map((c) => c.options.method),
    ['POST', 'PUT', 'PATCH', 'DELETE'],
  );
  assert.equal(calls[0].options.body, JSON.stringify({ name: 'A' }));
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
  assert.equal(calls[3].options.body, undefined);
});

test('handles 204 No Content and invalid JSON safely', async () => {
  mockFetch({ status: 204, body: '' });
  const noContent = await apiClient.delete('/items/1', { baseUrl: 'http://localhost:5000/api' });
  assert.equal(noContent, null);

  mockFetch({ status: 200, body: '{invalid-json', contentType: 'application/json' });
  const invalidJson = await apiClient.get('/broken', { baseUrl: 'http://localhost:5000/api' });
  assert.equal(invalidJson, null);
});

test('normalizeBaseUrl handles trailing slashes, missing /api, and empty values', () => {
  assert.equal(normalizeBaseUrl(''), '/api');
  assert.equal(normalizeBaseUrl('http://localhost:5000'), 'http://localhost:5000/api');
  assert.equal(normalizeBaseUrl('https://fittrack-api.example.com/'), 'https://fittrack-api.example.com/api');
  assert.equal(normalizeBaseUrl('https://fittrack-api.example.com/api/'), 'https://fittrack-api.example.com/api');
});

test('throws ApiError on HTTP errors with parsed message and status', async () => {
  mockFetch({
    status: 400,
    statusText: 'Bad Request',
    body: JSON.stringify({ message: 'Invalid payload' }),
  });

  await assert.rejects(
    () => apiClient.post('/items', {}, { baseUrl: 'http://localhost:5000/api' }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 400);
      assert.equal(err.message, 'Invalid payload');
      assert.deepEqual(err.data, { message: 'Invalid payload' });
      return true;
    },
  );
});
