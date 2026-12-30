import { parseCookies } from '../utils/cookies.js';
import { findActiveSessionByToken } from '../services/sessionService.js';

export function createAuthMiddleware({ getPool, cookieName }) {
  return async function requireAuth(request, response, next) {
    try {
      const cookies = parseCookies(request.headers.cookie);
      const token = cookies[cookieName];

      if (!token || typeof token !== 'string' || token.length > 256) {
        return response.status(401).json({
          success: false,
          message: 'Authentication required',
          data: null
        });
      }

      const active = await findActiveSessionByToken(getPool(), token);
      if (!active) {
        return response.status(401).json({
          success: false,
          message: 'Authentication required',
          data: null
        });
      }

      request.user = active.user;
      request.session = active.session;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
