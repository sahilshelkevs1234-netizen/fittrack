import { Router } from 'express';
import { createWorkoutLogController } from '../controllers/workoutLogController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createCsrfMiddleware } from '../middleware/csrfMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import {
  createWorkoutLogValidation,
  listWorkoutLogsValidation,
  updateWorkoutLogValidation,
  workoutLogIdValidation
} from '../validators/workoutValidators.js';

export function createWorkoutLogRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createWorkoutLogController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });
  const requireCsrf = createCsrfMiddleware({ frontendOrigin: authConfig.frontendOrigin });

  router.get('/', requireAuth, listWorkoutLogsValidation, handleValidationErrors, controller.list);
  router.post('/', requireAuth, requireCsrf, createWorkoutLogValidation, handleValidationErrors, controller.create);
  router.put('/:id', requireAuth, requireCsrf, updateWorkoutLogValidation, handleValidationErrors, controller.update);
  router.delete('/:id', requireAuth, requireCsrf, workoutLogIdValidation, handleValidationErrors, controller.remove);

  return router;
}
