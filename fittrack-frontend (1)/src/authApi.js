import { apiClient, ApiError } from './api.js';

export function formatAuthError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;

  if (error instanceof ApiError) {
    const fieldErrors = error.data?.errors;
    if (Array.isArray(fieldErrors) && fieldErrors.length > 0) {
      const messages = fieldErrors
        .map((item) => item?.message)
        .filter((msg) => typeof msg === 'string' && msg.trim().length > 0);
      if (messages.length > 0) {
        return messages.join(' ');
      }
    }
    if (error.message && error.message.trim()) {
      return error.message;
    }
    return fallback;
  }

  if (error instanceof TypeError) {
    return 'Unable to reach the server. Please check that the backend is running.';
  }

  return error.message || fallback;
}

export function createAuthService(client = apiClient) {
  return {
    async register({ name, email, password }) {
      const response = await client.post('/auth/register', { name, email, password });
      return response?.data?.user ?? null;
    },

    async login({ email, password }) {
      const response = await client.post('/auth/login', { email, password });
      return {
        user: response?.data?.user ?? null,
        csrfToken: response?.data?.csrfToken ?? null,
      };
    },

    async getMe() {
      const response = await client.get('/auth/me');
      return response?.data?.user ?? null;
    },

    async getCsrf() {
      const response = await client.get('/auth/csrf');
      return response?.data?.csrfToken ?? null;
    },

    async logout(csrfToken) {
      const headers = csrfToken ? { 'X-CSRF-Token': csrfToken } : {};
      await client.post('/auth/logout', undefined, { headers });
    },
  };
}

export const authApi = createAuthService(apiClient);
