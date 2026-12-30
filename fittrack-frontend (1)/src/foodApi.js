import { apiClient } from './api.js';
import { csrfHeaders } from './profileGoalsApi.js';

export const MEAL_LABEL_TO_API = {
  Breakfast: 'breakfast',
  Lunch: 'lunch',
  'Evening Snacks': 'evening_snacks',
  Dinner: 'dinner',
};

export const MEAL_API_TO_LABEL = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  evening_snacks: 'Evening Snacks',
  dinner: 'Dinner',
};

export function toApiMealType(label) {
  return MEAL_LABEL_TO_API[label] || (MEAL_API_TO_LABEL[label] ? label : 'breakfast');
}

export function fromApiMealType(value) {
  return MEAL_API_TO_LABEL[value] || 'Breakfast';
}

export function createFoodService(client = apiClient) {
  return {
    async listFoods(search = '') {
      const trimmed = typeof search === 'string' ? search.trim() : '';
      const query = trimmed ? `?search=${encodeURIComponent(trimmed)}` : '';
      const response = await client.get(`/foods${query}`);
      return Array.isArray(response?.data?.foods) ? response.data.foods : [];
    },

    async listFoodLogs({ date, mealType } = {}) {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      if (mealType) params.set('meal_type', mealType);
      const query = params.toString() ? `?${params.toString()}` : '';
      const response = await client.get(`/food-logs${query}`);
      return {
        logs: Array.isArray(response?.data?.logs) ? response.data.logs : [],
        summary: response?.data?.summary ?? {
          total_calories: 0,
          meals: { breakfast: 0, lunch: 0, evening_snacks: 0, dinner: 0 },
        },
      };
    },

    async createFoodLog(payload, csrfToken) {
      const response = await client.post('/food-logs', payload, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.log ?? null;
    },

    async updateFoodLog(id, payload, csrfToken) {
      const response = await client.put(`/food-logs/${id}`, payload, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.log ?? null;
    },

    async deleteFoodLog(id, csrfToken) {
      await client.delete(`/food-logs/${id}`, {
        headers: csrfHeaders(csrfToken),
      });
      return null;
    },
  };
}

export const foodApi = createFoodService(apiClient);
