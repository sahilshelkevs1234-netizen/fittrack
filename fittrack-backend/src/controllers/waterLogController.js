import {
  createWaterLog,
  deleteWaterLog,
  listWaterLogs,
  updateWaterLog
} from '../services/waterLogService.js';

export function createWaterLogController({ getPool }) {
  return {
    async list(request, response, next) {
      try {
        const result = await listWaterLogs(getPool(), request.user.id, {
          date: request.query.date
        });

        return response.status(200).json({
          success: true,
          message: 'Water logs retrieved successfully',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async create(request, response, next) {
      try {
        const { amount_ml, log_date } = request.body;
        const log = await createWaterLog(getPool(), request.user.id, {
          amount_ml,
          log_date
        });

        return response.status(201).json({
          success: true,
          message: 'Water log created successfully',
          data: { log }
        });
      } catch (error) {
        return next(error);
      }
    },

    async update(request, response, next) {
      try {
        const { amount_ml, log_date } = request.body;
        const log = await updateWaterLog(getPool(), request.user.id, request.params.id, {
          amount_ml,
          log_date
        });

        return response.status(200).json({
          success: true,
          message: 'Water log updated successfully',
          data: { log }
        });
      } catch (error) {
        return next(error);
      }
    },

    async remove(request, response, next) {
      try {
        await deleteWaterLog(getPool(), request.user.id, request.params.id);
        return response.status(200).json({
          success: true,
          message: 'Water log deleted successfully',
          data: null
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
