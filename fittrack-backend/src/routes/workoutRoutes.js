import { Router } from 'express';
import { createWorkoutController } from '../controllers/workoutController.js';
import { handleValidationErrors } from '../validators/authValidators.js';
import { workoutSearchValidation } from '../validators/workoutValidators.js';

export function createWorkoutRoutes({ getPool }) {
  const router = Router();
  const controller = createWorkoutController({ getPool });

  router.get('/', workoutSearchValidation, handleValidationErrors, controller.list);

  return router;
}
