import {
  createGoal,
  deleteGoal,
  listGoalsByUser,
  setGoalActivation,
  updateGoal
} from '../services/goalService.js';

export function createGoalController({ getPool }) {
  return {
    async list(request, response, next) {
      try {
        const goals = await listGoalsByUser(getPool(), request.user.id);
        return response.status(200).json({
          success: true,
          message: 'Goals retrieved successfully',
          data: { goals }
        });
      } catch (error) {
        return next(error);
      }
    },

    async create(request, response, next) {
      try {
        const { goal_type, target_weight = null, start_date } = request.body;
        const goal = await createGoal(getPool(), request.user.id, {
          goal_type,
          target_weight,
          start_date
        });

        return response.status(201).json({
          success: true,
          message: 'Goal created successfully',
          data: { goal }
        });
      } catch (error) {
        return next(error);
      }
    },

    async update(request, response, next) {
      try {
        const { goal_type, target_weight = null, start_date } = request.body;
        const goal = await updateGoal(getPool(), request.user.id, request.params.id, {
          goal_type,
          target_weight,
          start_date
        });

        return response.status(200).json({
          success: true,
          message: 'Goal updated successfully',
          data: { goal }
        });
      } catch (error) {
        return next(error);
      }
    },

    async setActivation(request, response, next) {
      try {
        const goal = await setGoalActivation(
          getPool(),
          request.user.id,
          request.params.id,
          request.body.is_active
        );

        return response.status(200).json({
          success: true,
          message: request.body.is_active ? 'Goal activated successfully' : 'Goal deactivated successfully',
          data: { goal }
        });
      } catch (error) {
        return next(error);
      }
    },

    async remove(request, response, next) {
      try {
        await deleteGoal(getPool(), request.user.id, request.params.id);
        return response.status(200).json({
          success: true,
          message: 'Goal deleted successfully',
          data: null
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
