import { AppError } from '../utils/appError.js';

export function errorMiddleware(error, _request, response, next) {
  if (response.headersSent) return next(error);

  if (error instanceof AppError) {
    const body = {
      success: false,
      message: error.message,
      data: null
    };
    if (error.errors) body.errors = error.errors;
    return response.status(error.statusCode).json(body);
  }

  const malformedJson = error.type === 'entity.parse.failed';
  const status = malformedJson ? 400 : 500;
  return response.status(status).json({
    success: false,
    message: malformedJson ? 'Malformed JSON request' : 'Internal server error',
    data: null
  });
}
