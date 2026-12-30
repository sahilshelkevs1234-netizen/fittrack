import { apiClient } from './api.js';
import { csrfHeaders } from './profileGoalsApi.js';

export function createWorkoutService(client = apiClient) {
  return {
    async listWorkouts({ search = '', activityType = '' } = {}) {
      const params = new URLSearchParams();
      const trimmedSearch = typeof search === 'string' ? search.trim() : '';
      const trimmedType = typeof activityType === 'string' ? activityType.trim() : '';
      if (trimmedSearch) params.set('search', trimmedSearch);
      if (trimmedType) params.set('activity_type', trimmedType);
      const query = params.toString() ? `?${params.toString()}` : '';
      const response = await client.get(`/workouts${query}`);
      return Array.isArray(response?.data?.workouts) ? response.data.workouts : [];
    },

    async listWorkoutLogs({ date } = {}) {
      const query = date ? `?date=${encodeURIComponent(date)}` : '';
      const response = await client.get(`/workout-logs${query}`);
      return {
        logs: Array.isArray(response?.data?.logs) ? response.data.logs : [],
        summary: response?.data?.summary ?? { total_duration_minutes: 0, session_count: 0 },
      };
    },

    async createWorkoutLog(payload, csrfToken) {
      const response = await client.post('/workout-logs', payload, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.log ?? null;
    },

    async updateWorkoutLog(id, payload, csrfToken) {
      const response = await client.put(`/workout-logs/${id}`, payload, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.log ?? null;
    },

    async deleteWorkoutLog(id, csrfToken) {
      await client.delete(`/workout-logs/${id}`, {
        headers: csrfHeaders(csrfToken),
      });
      return null;
    },
  };
}

export const workoutApi = createWorkoutService(apiClient);
