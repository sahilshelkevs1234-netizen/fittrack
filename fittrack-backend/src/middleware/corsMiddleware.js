function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === '*') return null;
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function createCorsMiddleware({ frontendOrigin }) {
  const allowedOrigin = normalizeOrigin(frontendOrigin);

  return function corsMiddleware(request, response, next) {
    const rawOrigin = request.headers.origin;
    if (!rawOrigin) return next();

    const origin = normalizeOrigin(rawOrigin);
    if (!origin || !allowedOrigin || origin !== allowedOrigin) {
      return response.status(403).json({
        success: false,
        message: 'Origin not allowed',
        data: null
      });
    }

    response.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Credentials', 'true');

    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, PUT, PATCH, POST, DELETE, OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
      return response.status(204).end();
    }

    return next();
  };
}
