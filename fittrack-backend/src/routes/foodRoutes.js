import { Router } from 'express';
import { createFoodController } from '../controllers/foodController.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import { foodSearchValidation } from '../validators/foodValidators.js';

export function createFoodRoutes({ getPool }) {
  const router = Router();
  const controller = createFoodController({ getPool });

  router.get('/', foodSearchValidation, handleValidationErrors, controller.list);

  return router;
}
