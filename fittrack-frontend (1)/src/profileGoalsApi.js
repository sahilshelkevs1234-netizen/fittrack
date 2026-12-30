import { apiClient } from './api.js';

export const ACTIVITY_LABEL_TO_API = {
  Sedentary: 'sedentary',
  'Lightly active': 'lightly_active',
  'Moderately active': 'moderately_active',
  'Very active': 'very_active',
};

export const ACTIVITY_API_TO_LABEL = {
  sedentary: 'Sedentary',
  lightly_active: 'Lightly active',
  moderately_active: 'Moderately active',
  very_active: 'Very active',
};

export const GOAL_LABEL_TO_API = {
  'Weight Loss': 'weight_loss',
  'Weight Maintenance': 'weight_maintenance',
  'Weight Gain': 'weight_gain',
};

export const GOAL_API_TO_LABEL = {
  weight_loss: 'Weight Loss',
  weight_maintenance: 'Weight Maintenance',
  weight_gain: 'Weight Gain',
};

export function toApiActivity(label) {
  return ACTIVITY_LABEL_TO_API[label] || (ACTIVITY_API_TO_LABEL[label] ? label : 'moderately_active');
}

export function fromApiActivity(value) {
  return ACTIVITY_API_TO_LABEL[value] || 'Moderately active';
}

export function toApiGoalType(label) {
  return GOAL_LABEL_TO_API[label] || (GOAL_API_TO_LABEL[label] ? label : 'weight_loss');
}

export function fromApiGoalType(value) {
  return GOAL_API_TO_LABEL[value] || 'Weight Loss';
}

export function csrfHeaders(csrfToken) {
  return csrfToken ? { 'X-CSRF-Token': csrfToken } : {};
}

export function createProfileGoalsService(client = apiClient) {
  return {
    async getProfile() {
      const response = await client.get('/profile');
      return response?.data?.profile ?? null;
    },

    async upsertProfile(profileData, csrfToken) {
      const response = await client.put('/profile', profileData, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.profile ?? null;
    },

    async listGoals() {
      const response = await client.get('/goals');
      return Array.isArray(response?.data?.goals) ? response.data.goals : [];
    },

    async createGoal(goalData, csrfToken) {
      const response = await client.post('/goals', goalData, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.goal ?? null;
    },

    async updateGoal(id, goalData, csrfToken) {
      const response = await client.put(`/goals/${id}`, goalData, {
        headers: csrfHeaders(csrfToken),
      });
      return response?.data?.goal ?? null;
    },

    async setGoalActivation(id, isActive, csrfToken) {
      const response = await client.patch(
        `/goals/${id}/activate`,
        { is_active: Boolean(isActive) },
        { headers: csrfHeaders(csrfToken) },
      );
      return response?.data?.goal ?? null;
    },

    async deleteGoal(id, csrfToken) {
      await client.delete(`/goals/${id}`, {
        headers: csrfHeaders(csrfToken),
      });
      return null;
    },
  };
}

export const profileGoalsApi = createProfileGoalsService(apiClient);
