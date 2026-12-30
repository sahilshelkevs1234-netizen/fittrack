import { Router } from 'express';
import { createGoalController } from '../controllers/goalController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createCsrfMiddleware } from '../middleware/csrfMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import {
  activateGoalValidation,
  createGoalValidation,
  goalIdValidation,
  updateGoalValidation
} from '../validators/goalValidators.js';

export function createGoalRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createGoalController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });
  const requireCsrf = createCsrfMiddleware({ frontendOrigin: authConfig.frontendOrigin });

  router.get('/', requireAuth, controller.list);
  router.post('/', requireAuth, requireCsrf, createGoalValidation, handleValidationErrors, controller.create);
  router.put('/:id', requireAuth, requireCsrf, updateGoalValidation, handleValidationErrors, controller.update);
  router.patch('/:id/activate', requireAuth, requireCsrf, activateGoalValidation, handleValidationErrors, controller.setActivation);
  router.delete('/:id', requireAuth, requireCsrf, goalIdValidation, handleValidationErrors, controller.remove);

  return router;
}
