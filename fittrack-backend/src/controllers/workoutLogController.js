import {
  createWorkoutLog,
  deleteWorkoutLog,
  listWorkoutLogs,
  updateWorkoutLog
} from '../services/workoutLogService.js';

export function createWorkoutLogController({ getPool }) {
  return {
    async list(request, response, next) {
      try {
        const result = await listWorkoutLogs(getPool(), request.user.id, {
          date: request.query.date
        });

        return response.status(200).json({
          success: true,
          message: 'Workout logs retrieved successfully',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async create(request, response, next) {
      try {
        const { workout_id, duration_minutes, log_date } = request.body;
        const log = await createWorkoutLog(getPool(), request.user.id, {
          workout_id,
          duration_minutes,
          log_date
        });

        return response.status(201).json({
          success: true,
          message: 'Workout log created successfully',
          data: { log }
        });
      } catch (error) {
        return next(error);
      }
    },

    async update(request, response, next) {
      try {
        const { workout_id, duration_minutes, log_date } = request.body;
        const log = await updateWorkoutLog(getPool(), request.user.id, request.params.id, {
          workout_id,
          duration_minutes,
          log_date
        });

        return response.status(200).json({
          success: true,
          message: 'Workout log updated successfully',
          data: { log }
        });
      } catch (error) {
        return next(error);
      }
    },

    async remove(request, response, next) {
      try {
        await deleteWorkoutLog(getPool(), request.user.id, request.params.id);
        return response.status(200).json({
          success: true,
          message: 'Workout log deleted successfully',
          data: null
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
