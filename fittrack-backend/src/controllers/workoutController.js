import { listWorkouts } from '../services/workoutService.js';

export function createWorkoutController({ getPool }) {
  return {
    async list(request, response, next) {
      try {
        const workouts = await listWorkouts(getPool(), {
          search: request.query.search,
          activityType: request.query.activity_type ?? request.query.category
        });
        return response.status(200).json({
          success: true,
          message: 'Workouts retrieved successfully',
          data: { workouts }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
