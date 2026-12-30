import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../src/api.js';
import { createAuthService, formatAuthError } from '../src/authApi.js';

function makeMockClient(handler) {
  const calls = [];
  const call = (method) => async (path, arg2, arg3) => {
    const body = method === 'GET' || method === 'DELETE' ? undefined : arg2;
    const options = method === 'GET' || method === 'DELETE' ? arg2 : arg3;
    calls.push({ method, path, body, options });
    return handler({ method, path, body, options });
  };
  return {
    calls,
    client: {
      get: call('GET'),
      post: call('POST'),
      put: call('PUT'),
      patch: call('PATCH'),
      delete: call('DELETE'),
    },
  };
}

test('register posts to /auth/register and returns created user', async () => {
  const user = { id: 1, name: 'Ada', email: 'ada@example.com' };
  const { calls, client } = makeMockClient(async () => ({
    success: true,
    message: 'Account registered successfully',
    data: { user },
  }));
  const auth = createAuthService(client);

  const result = await auth.register({ name: 'Ada', email: 'ada@example.com', password: 'Password123!' });
  assert.deepEqual(result, user);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].path, '/auth/register');
  assert.deepEqual(calls[0].body, { name: 'Ada', email: 'ada@example.com', password: 'Password123!' });
});

test('login posts to /auth/login and returns user and csrfToken', async () => {
  const user = { id: 1, name: 'Ada', email: 'ada@example.com' };
  const { calls, client } = makeMockClient(async () => ({
    success: true,
    message: 'Login successful',
    data: { user, csrfToken: 'csrf-123' },
  }));
  const auth = createAuthService(client);

  const result = await auth.login({ email: 'ada@example.com', password: 'Password123!' });
  assert.deepEqual(result, { user, csrfToken: 'csrf-123' });
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].path, '/auth/login');
});

test('getMe calls /auth/me and getCsrf calls /auth/csrf', async () => {
  const user = { id: 2, name: 'Grace', email: 'grace@example.com' };
  const { calls, client } = makeMockClient(async ({ path }) => {
    if (path === '/auth/me') return { success: true, data: { user } };
    if (path === '/auth/csrf') return { success: true, data: { csrfToken: 'rotated-csrf' } };
    return null;
  });
  const auth = createAuthService(client);

  assert.deepEqual(await auth.getMe(), user);
  assert.equal(await auth.getCsrf(), 'rotated-csrf');
  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/auth/me'],
    ['GET', '/auth/csrf'],
  ]);
});

test('logout posts to /auth/logout without body and with X-CSRF-Token header', async () => {
  const { calls, client } = makeMockClient(async () => ({ success: true, data: null }));
  const auth = createAuthService(client);

  await auth.logout('csrf-xyz');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].path, '/auth/logout');
  assert.equal(calls[0].body, undefined);
  assert.deepEqual(calls[0].options, { headers: { 'X-CSRF-Token': 'csrf-xyz' } });
});

test('formatAuthError combines backend validation errors and handles network errors', () => {
  const validationError = new ApiError('Validation failed', {
    status: 400,
    data: {
      errors: [
        { field: 'email', message: 'Please provide a valid email address' },
        { field: 'password', message: 'Password must be at least 8 characters long' },
      ],
    },
  });
  assert.equal(
    formatAuthError(validationError),
    'Please provide a valid email address Password must be at least 8 characters long',
  );

  const duplicateError = new ApiError('An account with this email already exists', { status: 409 });
  assert.equal(formatAuthError(duplicateError), 'An account with this email already exists');

  const networkError = new TypeError('Failed to fetch');
  assert.equal(
    formatAuthError(networkError),
    'Unable to reach the server. Please check that the backend is running.',
  );
});
