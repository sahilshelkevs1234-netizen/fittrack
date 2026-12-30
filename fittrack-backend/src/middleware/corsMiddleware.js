export function createCorsMiddleware({ frontendOrigin }) {
  return function corsMiddleware(request, response, next) {
    const origin = request.headers.origin;
    if (!origin) return next();

    if (origin !== frontendOrigin) {
      return response.status(403).json({
        success: false,
        message: 'Origin not allowed',
        data: null
      });
    }

    response.setHeader('Access-Control-Allow-Origin', frontendOrigin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Credentials', 'true');

    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
      return response.status(204).end();
    }

    return next();
  };
}
