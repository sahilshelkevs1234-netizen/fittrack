import { rateLimit } from 'express-rate-limit';

export function createLoginRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    limit: options.limit ?? 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many login attempts. Please try again later.',
      data: null
    },
    ...options
  });
}
