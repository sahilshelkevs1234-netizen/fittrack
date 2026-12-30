import { Router } from 'express';
import { checkDatabase, getPool as defaultGetPool } from '../config/db.js';

export function createHealthRoutes({ getPool = defaultGetPool } = {}) {
  const router = Router();

  router.get('/health', (_request, response) => {
    response.status(200).json({
      success: true,
      message: 'FitTrack backend is running',
      data: { status: 'healthy' }
    });
  });

  router.get('/health/db', async (_request, response) => {
    try {
      await checkDatabase(getPool());
      return response.status(200).json({
        success: true,
        message: 'Database connection is healthy',
        data: { status: 'healthy', database: 'connected' }
      });
    } catch {
      return response.status(503).json({
        success: false,
        message: 'Database connection is unavailable',
        data: { status: 'unhealthy', database: 'disconnected' }
      });
    }
  });

  return router;
}

export default createHealthRoutes();
