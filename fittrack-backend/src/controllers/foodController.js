import { listFoods } from '../services/foodService.js';

export function createFoodController({ getPool }) {
  return {
    async list(request, response, next) {
      try {
        const foods = await listFoods(getPool(), request.query.search);
        return response.status(200).json({
          success: true,
          message: 'Foods retrieved successfully',
          data: { foods }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
