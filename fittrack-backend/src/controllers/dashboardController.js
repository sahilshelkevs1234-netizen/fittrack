import { getDashboardSummary } from '../services/dashboardService.js';

export function createDashboardController({ getPool }) {
  return {
    async get(request, response, next) {
      try {
        const date = request.query.date ?? new Date().toISOString().slice(0, 10);
        const dashboard = await getDashboardSummary(getPool(), request.user, date);
        return response.status(200).json({
          success: true,
          message: 'Dashboard retrieved successfully',
          data: dashboard
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
