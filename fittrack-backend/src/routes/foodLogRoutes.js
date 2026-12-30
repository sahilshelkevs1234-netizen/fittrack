import { Router } from 'express';
import { createFoodLogController } from '../controllers/foodLogController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createCsrfMiddleware } from '../middleware/csrfMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import {
  createFoodLogValidation,
  foodLogIdValidation,
  listFoodLogsValidation,
  updateFoodLogValidation
} from '../validators/foodValidators.js';

export function createFoodLogRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createFoodLogController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });
  const requireCsrf = createCsrfMiddleware({ frontendOrigin: authConfig.frontendOrigin });

  router.get('/', requireAuth, listFoodLogsValidation, handleValidationErrors, controller.list);
  router.post('/', requireAuth, requireCsrf, createFoodLogValidation, handleValidationErrors, controller.create);
  router.put('/:id', requireAuth, requireCsrf, updateFoodLogValidation, handleValidationErrors, controller.update);
  router.delete('/:id', requireAuth, requireCsrf, foodLogIdValidation, handleValidationErrors, controller.remove);

  return router;
}
