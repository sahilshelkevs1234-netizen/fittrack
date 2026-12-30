import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';

test('GET /api/health returns the health response', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    success: true,
    message: 'FitTrack backend is running',
    data: { status: 'healthy' }
  });
});

test('unknown API routes return JSON', async () => {
  const response = await request(app).get('/api/unknown');
  assert.equal(response.status, 404);
  assert.match(response.headers['content-type'], /application\/json/);
  assert.deepEqual(response.body, { success: false, message: 'Route not found', data: null });
});
