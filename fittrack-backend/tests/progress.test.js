import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthConfig } from '../src/config/authConfig.js';
import { resolveDateRange } from '../src/services/progressService.js';

const testAuthConfig = readAuthConfig({
  NODE_ENV: 'test',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  COOKIE_SECURE: 'false',
  SESSION_COOKIE_NAME: 'fittrack_session',
  SESSION_TTL_HOURS: '24',
  BCRYPT_ROUNDS: '4'
});

const unusedPool = {
  async execute() {
    throw new Error('Database should not be called in this offline test');
  }
};

test('resolveDateRange supports defaults, leap-year max, and rejects invalid ranges', () => {
  assert.deepEqual(resolveDateRange(undefined, undefined, '2026-01-15'), {
    startDate: '2026-01-09',
    endDate: '2026-01-15',
    startMs: Date.UTC(2026, 0, 9),
    days: 7
  });

  const custom = resolveDateRange('2026-01-10', '2026-01-12', '2026-01-15');
  assert.equal(custom.days, 3);

  const maxAllowed = resolveDateRange('2024-01-01', '2024-12-31', '2026-01-15');
  assert.equal(maxAllowed.days, 366);

  assert.throws(() => resolveDateRange('2026-01-16', '2026-01-15'), { statusCode: 400 });
  assert.throws(() => resolveDateRange('2025-01-01', '2026-01-02'), { statusCode: 400 });
});

test('unauthenticated request to GET /api/progress returns 401', async () => {
  const app = createApp({ pool: unusedPool, authConfig: testAuthConfig });
  const response = await request(app).get('/api/progress');
  assert.equal(response.status, 401);
});

test('database errors in progress endpoint return consistent 500 JSON', async () => {
  const failingPool = {
    async execute(sql) {
      if (sql.includes('FROM sessions')) {
        return [[{
          session_id: 1,
          csrf_token_hash: 'a'.repeat(64),
          expires_at: '2099-01-01 00:00:00',
          user_id: 42,
          name: 'Test',
          email: 'test@example.com',
          created_at: '2026-01-01',
          updated_at: '2026-01-01'
        }]];
      }
      if (sql.includes('UPDATE sessions')) return [{ affectedRows: 1 }];
      throw new Error('Simulated DB failure');
    }
  };

  const app = createApp({ pool: failingPool, authConfig: testAuthConfig });
  const response = await request(app)
    .get('/api/progress?start_date=2026-01-10&end_date=2026-01-12')
    .set('Cookie', 'fittrack_session=valid-test-token');

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Internal server error',
    data: null
  });
});
