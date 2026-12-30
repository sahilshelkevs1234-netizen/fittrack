import {
  createFoodLog,
  deleteFoodLog,
  listFoodLogs,
  updateFoodLog
} from '../services/foodLogService.js';

export function createFoodLogController({ getPool }) {
  return {
    async list(request, response, next) {
      try {
        const result = await listFoodLogs(getPool(), request.user.id, {
          date: request.query.date,
          mealType: request.query.meal_type
        });

        return response.status(200).json({
          success: true,
          message: 'Food logs retrieved successfully',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async create(request, response, next) {
      try {
        const { food_id, quantity_grams, meal_type, log_date } = request.body;
        const log = await createFoodLog(getPool(), request.user.id, {
          food_id,
          quantity_grams,
          meal_type,
          log_date
        });

        return response.status(201).json({
          success: true,
          message: 'Food log created successfully',
          data: { log }
        });
      } catch (error) {
        return next(error);
      }
    },

    async update(request, response, next) {
      try {
        const { food_id, quantity_grams, meal_type, log_date } = request.body;
        const log = await updateFoodLog(getPool(), request.user.id, request.params.id, {
          food_id,
          quantity_grams,
          meal_type,
          log_date
        });

        return response.status(200).json({
          success: true,
          message: 'Food log updated successfully',
          data: { log }
        });
      } catch (error) {
        return next(error);
      }
    },

    async remove(request, response, next) {
      try {
        await deleteFoodLog(getPool(), request.user.id, request.params.id);
        return response.status(200).json({
          success: true,
          message: 'Food log deleted successfully',
          data: null
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
