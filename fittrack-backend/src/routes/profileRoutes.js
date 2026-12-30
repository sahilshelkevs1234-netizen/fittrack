import { Router } from 'express';
import { createProfileController } from '../controllers/profileController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createCsrfMiddleware } from '../middleware/csrfMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import { upsertProfileValidation } from '../validators/profileValidators.js';

export function createProfileRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createProfileController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });
  const requireCsrf = createCsrfMiddleware({ frontendOrigin: authConfig.frontendOrigin });

  router.get('/', requireAuth, controller.get);
  router.put('/', requireAuth, requireCsrf, upsertProfileValidation, handleValidationErrors, controller.upsert);

  return router;
}
