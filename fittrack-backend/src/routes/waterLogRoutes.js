import { Router } from 'express';
import { createWaterLogController } from '../controllers/waterLogController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createCsrfMiddleware } from '../middleware/csrfMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import {
  createWaterLogValidation,
  listWaterLogsValidation,
  updateWaterLogValidation,
  waterLogIdValidation
} from '../validators/waterValidators.js';

export function createWaterLogRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createWaterLogController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });
  const requireCsrf = createCsrfMiddleware({ frontendOrigin: authConfig.frontendOrigin });

  router.get('/', requireAuth, listWaterLogsValidation, handleValidationErrors, controller.list);
  router.post('/', requireAuth, requireCsrf, createWaterLogValidation, handleValidationErrors, controller.create);
  router.put('/:id', requireAuth, requireCsrf, updateWaterLogValidation, handleValidationErrors, controller.update);
  router.delete('/:id', requireAuth, requireCsrf, waterLogIdValidation, handleValidationErrors, controller.remove);

  return router;
}
