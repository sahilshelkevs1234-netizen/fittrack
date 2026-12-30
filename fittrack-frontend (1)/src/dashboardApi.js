import { apiClient } from './api.js';

export function createDashboardService(client = apiClient) {
  return {
    async getDashboard(date) {
      const query = date ? `?date=${encodeURIComponent(date)}` : '';
      const response = await client.get(`/dashboard${query}`);
      return response?.data ?? null;
    },
  };
}

export const dashboardApi = createDashboardService(apiClient);
