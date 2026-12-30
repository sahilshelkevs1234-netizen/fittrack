import { hashToken, safeEqualHex } from '../utils/crypto.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createCsrfMiddleware({ frontendOrigin }) {
  return function requireCsrf(request, response, next) {
    if (safeMethods.has(request.method)) return next();

    const origin = request.headers.origin;
    if (origin && origin !== frontendOrigin) {
      return response.status(403).json({
        success: false,
        message: 'Origin not allowed',
        data: null
      });
    }

    const token = request.get('X-CSRF-Token');
    const expectedHash = request.session?.csrfTokenHash;

    if (!token || !expectedHash || !safeEqualHex(hashToken(token), expectedHash)) {
      return response.status(403).json({
        success: false,
        message: 'Invalid CSRF token',
        data: null
      });
    }

    return next();
  };
}
