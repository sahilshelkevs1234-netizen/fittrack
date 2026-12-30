export function notFoundMiddleware(_request, response) {
  response.status(404).json({
    success: false,
    message: 'Route not found',
    data: null
  });
}
