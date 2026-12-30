import { hashToken, safeEqualHex } from '../utils/crypto.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    const parsed = new URL(value.trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function createCsrfMiddleware({ frontendOrigin }) {
  const allowedOrigin = normalizeOrigin(frontendOrigin);

  return function requireCsrf(request, response, next) {
    if (safeMethods.has(request.method)) return next();

    const rawOrigin = request.headers.origin;
    if (rawOrigin) {
      const origin = normalizeOrigin(rawOrigin);
      if (!origin || !allowedOrigin || origin !== allowedOrigin) {
        return response.status(403).json({
          success: false,
          message: 'Origin not allowed',
          data: null
        });
      }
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
