import { Router } from 'express';
import { createAuthController } from '../controllers/authController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createCsrfMiddleware } from '../middleware/csrfMiddleware.js';
import { createLoginRateLimiter } from '../middleware/rateLimitMiddleware.js';
import {
  handleValidationErrors,
  loginValidation,
  registerValidation
} from '../validators/authValidators.js';

export function createAuthRoutes({ getPool, authConfig, loginRateLimit }) {
  const router = Router();
  const controller = createAuthController({ getPool, authConfig });
  const requireAuth = createAuthMiddleware({
    getPool,
    cookieName: authConfig.cookieName
  });
  const requireCsrf = createCsrfMiddleware({
    frontendOrigin: authConfig.frontendOrigin
  });
  const loginLimiter = createLoginRateLimiter(loginRateLimit);

  router.post('/register', registerValidation, handleValidationErrors, controller.register);
  router.post('/login', loginLimiter, loginValidation, handleValidationErrors, controller.login);
  router.get('/me', requireAuth, controller.me);
  router.get('/csrf', requireAuth, controller.csrf);
  router.post('/logout', requireAuth, requireCsrf, controller.logout);

  return router;
}
