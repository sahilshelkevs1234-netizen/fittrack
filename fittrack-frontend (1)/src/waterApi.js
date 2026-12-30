import { apiClient } from './api.js';
import { csrfHeaders } from './profileGoalsApi.js';

export function createWaterService(client = apiClient) {
  return {
    async listWaterLogs({ date } = {}) {
      const query = date ? `?date=${encodeURIComponent(date)}` : '';
      const response = await client.get(`/water-logs${query}`);
      return {
        logs: Array.isArray(response?.data?.logs) ? response.data.logs : [],
        summary: response?.data?.summary ?? { total_ml: 0, entry_count: 0 },
      };
    },

    async createWaterLog(payload, csrfToken) {
      const response = await client.post('/water-logs', payload, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.log ?? null;
    },

    async updateWaterLog(id, payload, csrfToken) {
      const response = await client.put(`/water-logs/${id}`, payload, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.log ?? null;
    },

    async deleteWaterLog(id, csrfToken) {
      await client.delete(`/water-logs/${id}`, {
        headers: csrfHeaders(csrfToken),
      });
      return null;
    },
  };
}

export const waterApi = createWaterService(apiClient);
