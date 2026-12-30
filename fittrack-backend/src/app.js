import express from 'express';
import helmet from 'helmet';
import { loadAuthConfig } from './config/authConfig.js';
import { getPool } from './config/db.js';
import { createCorsMiddleware } from './middleware/corsMiddleware.js';
import { errorMiddleware } from './middleware/errorMiddleware.js';
import { notFoundMiddleware } from './middleware/notFoundMiddleware.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createDashboardRoutes } from './routes/dashboardRoutes.js';
import { createFoodLogRoutes } from './routes/foodLogRoutes.js';
import { createFoodRoutes } from './routes/foodRoutes.js';
import { createGoalRoutes } from './routes/goalRoutes.js';
import { createProfileRoutes } from './routes/profileRoutes.js';
import { createProgressRoutes } from './routes/progressRoutes.js';
import { createWaterLogRoutes } from './routes/waterLogRoutes.js';
import { createWorkoutLogRoutes } from './routes/workoutLogRoutes.js';
import { createWorkoutRoutes } from './routes/workoutRoutes.js';
import { createHealthRoutes } from './routes/healthRoutes.js';

export function createApp({ pool, authConfig, loginRateLimit } = {}) {
  const resolvedAuthConfig = authConfig ?? loadAuthConfig();
  const resolvePool = pool ? () => pool : getPool;

  const app = express();
  if (resolvedAuthConfig.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(createCorsMiddleware({ frontendOrigin: resolvedAuthConfig.frontendOrigin }));
  app.use(express.json());

  app.use('/api', createHealthRoutes({ getPool: resolvePool }));
  app.use('/api/auth', createAuthRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig,
    loginRateLimit
  }));
  app.use('/api/profile', createProfileRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use('/api/goals', createGoalRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use('/api/foods', createFoodRoutes({
    getPool: resolvePool
  }));
  app.use('/api/food-logs', createFoodLogRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use('/api/water-logs', createWaterLogRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use('/api/workouts', createWorkoutRoutes({
    getPool: resolvePool
  }));
  app.use('/api/workout-logs', createWorkoutLogRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use('/api/dashboard', createDashboardRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use('/api/progress', createProgressRoutes({
    getPool: resolvePool,
    authConfig: resolvedAuthConfig
  }));
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);
  return app;
}

export default createApp();
