import { getProgressSummary } from '../services/progressService.js';

export function createProgressController({ getPool }) {
  return {
    async get(request, response, next) {
      try {
        const progress = await getProgressSummary(getPool(), request.user.id, {
          startDate: request.query.start_date,
          endDate: request.query.end_date
        });

        return response.status(200).json({
          success: true,
          message: 'Progress retrieved successfully',
          data: progress
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
