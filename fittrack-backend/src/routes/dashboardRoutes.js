import { Router } from 'express';
import { query } from 'express-validator';
import { createDashboardController } from '../controllers/dashboardController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';

const dashboardQueryValidation = [
  query('date')
    .optional()
    .isString().withMessage('Date must be a string')
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Date must be a valid calendar date')
];

export function createDashboardRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createDashboardController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });

  router.get('/', requireAuth, dashboardQueryValidation, handleValidationErrors, controller.get);

  return router;
}
