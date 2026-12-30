import { loginUser, logoutSession, registerUser } from '../services/authService.js';
import { rotateCsrfToken } from '../services/sessionService.js';
import { sessionCookieOptions } from '../utils/cookies.js';

export function createAuthController({ getPool, authConfig }) {
  return {
    async register(request, response, next) {
      try {
        const { name, email, password } = request.body;
        const user = await registerUser(
          getPool(),
          { name, email, password },
          { bcryptRounds: authConfig.bcryptRounds }
        );

        return response.status(201).json({
          success: true,
          message: 'Account registered successfully',
          data: { user }
        });
      } catch (error) {
        return next(error);
      }
    },

    async login(request, response, next) {
      try {
        const { email, password } = request.body;
        const { user, sessionToken, csrfToken } = await loginUser(
          getPool(),
          { email, password },
          {
            sessionTtlHours: authConfig.sessionTtlHours,
            bcryptRounds: authConfig.bcryptRounds
          }
        );

        response.cookie(
          authConfig.cookieName,
          sessionToken,
          sessionCookieOptions(authConfig)
        );

        return response.status(200).json({
          success: true,
          message: 'Login successful',
          data: { user, csrfToken }
        });
      } catch (error) {
        return next(error);
      }
    },

    async me(request, response) {
      return response.status(200).json({
        success: true,
        message: 'Authenticated user retrieved',
        data: { user: request.user }
      });
    },

    async csrf(request, response, next) {
      try {
        const { csrfToken } = await rotateCsrfToken(getPool(), request.session.id);
        return response.status(200).json({
          success: true,
          message: 'CSRF token generated',
          data: { csrfToken }
        });
      } catch (error) {
        return next(error);
      }
    },

    async logout(request, response, next) {
      try {
        await logoutSession(getPool(), request.session.id);
        response.clearCookie(
          authConfig.cookieName,
          sessionCookieOptions(authConfig, { clear: true })
        );

        return response.status(200).json({
          success: true,
          message: 'Logout successful',
          data: null
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
