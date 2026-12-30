import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { errorMiddleware } from '../src/middleware/errorMiddleware.js';

function createTestApp() {
  const app = express();
  app.set('env', 'production');
  app.use(express.json());
  app.post('/test', (_request, response) => response.json({ success: true }));
  app.get('/test-error', () => { throw new Error('Controlled test error'); });
  app.use(errorMiddleware);
  return app;
}

test('malformed JSON returns a consistent 400 response', async () => {
  const response = await request(createTestApp())
    .post('/test')
    .set('Content-Type', 'application/json')
    .send('{"incomplete":');
  assert.equal(response.status, 400);
  assert.deepEqual(response.body, { success: false, message: 'Malformed JSON request', data: null });
});

test('an unexpected error returns a consistent 500 response', async () => {
  const response = await request(createTestApp()).get('/test-error');
  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { success: false, message: 'Internal server error', data: null });
});
