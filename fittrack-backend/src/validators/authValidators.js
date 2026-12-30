import { body, validationResult } from 'express-validator';

const emailNormalizeOptions = {
  gmail_remove_dots: false,
  gmail_remove_subaddress: false,
  gmail_convert_googlemaildotcom: false,
  outlookdotcom_remove_subaddress: false,
  yahoo_remove_subaddress: false,
  icloud_remove_subaddress: false
};

export const registerValidation = [
  body('name')
    .isString().withMessage('Name is required')
    .trim()
    .isLength({ min: 1, max: 100 }).withMessage('Name must be between 1 and 100 characters'),
  body('email')
    .isString().withMessage('Email is required')
    .trim()
    .isLength({ max: 254 }).withMessage('Email must be at most 254 characters')
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(emailNormalizeOptions),
  body('password')
    .isString().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters long')
    .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Password must be at most 72 bytes')
];

export const loginValidation = [
  body('email')
    .isString().withMessage('Email is required')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isLength({ max: 254 }).withMessage('Email is invalid')
    .normalizeEmail(emailNormalizeOptions),
  body('password')
    .isString().withMessage('Password is required')
    .notEmpty().withMessage('Password is required')
];

export function handleValidationErrors(request, response, next) {
  const result = validationResult(request);
  if (result.isEmpty()) return next();

  const errors = result.array({ onlyFirstError: true }).map(error => ({
    field: error.path,
    message: error.msg
  }));

  return response.status(400).json({
    success: false,
    message: 'Validation failed',
    data: null,
    errors
  });
}
