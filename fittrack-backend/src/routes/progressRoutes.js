import { Router } from 'express';
import { query } from 'express-validator';
import { createProgressController } from '../controllers/progressController.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { handleValidationErrors } from '../validators/authValidators.js';

const progressQueryValidation = [
  query('start_date')
    .optional()
    .isString().withMessage('start_date must be a string')
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('start_date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('start_date must be a valid calendar date'),
  query('end_date')
    .optional()
    .isString().withMessage('end_date must be a string')
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('end_date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('end_date must be a valid calendar date')
];

export function createProgressRoutes({ getPool, authConfig }) {
  const router = Router();
  const controller = createProgressController({ getPool });
  const requireAuth = createAuthMiddleware({ getPool, cookieName: authConfig.cookieName });

  router.get('/', requireAuth, progressQueryValidation, handleValidationErrors, controller.get);

  return router;
}
