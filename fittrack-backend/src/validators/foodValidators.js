import { body, param, query } from 'express-validator';

// Matches the existing food_logs.meal_type ENUM in database/schema.sql.
export const MEAL_TYPES = [
  'breakfast',
  'lunch',
  'evening_snacks',
  'dinner'
];

export const foodSearchValidation = [
  query('search')
    .optional()
    .isString().withMessage('Search query must be a string')
    .isLength({ max: 100 }).withMessage('Search query must be at most 100 characters')
];

export const listFoodLogsValidation = [
  query('date')
    .optional()
    .isString().withMessage('Date must be a string')
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Date must be a valid calendar date'),
  query('meal_type')
    .optional()
    .isString().withMessage('Meal type must be a string')
    .isIn(MEAL_TYPES).withMessage(`Meal type must be one of: ${MEAL_TYPES.join(', ')}`)
];

const foodLogBodyValidation = [
  body('food_id')
    .custom(value => typeof value !== 'boolean').withMessage('Food ID must be a positive integer')
    .isInt({ min: 1 }).withMessage('Food ID must be a positive integer')
    .toInt(),
  body('quantity_grams')
    .custom(value => typeof value !== 'boolean').withMessage('Quantity must be a positive number up to 9999999.99 grams')
    .isFloat({ gt: 0, max: 9999999.99 }).withMessage('Quantity must be a positive number up to 9999999.99 grams')
    .toFloat(),
  body('meal_type')
    .isString().withMessage('Meal type is required')
    .trim()
    .isIn(MEAL_TYPES).withMessage(`Meal type must be one of: ${MEAL_TYPES.join(', ')}`),
  body('log_date')
    .isString().withMessage('Log date is required')
    .trim()
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Log date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Log date must be a valid calendar date')
];

export const foodLogIdValidation = [
  param('id')
    .isInt({ min: 1 }).withMessage('Food log ID must be a positive integer')
    .toInt()
];

export const createFoodLogValidation = foodLogBodyValidation;

export const updateFoodLogValidation = [
  ...foodLogIdValidation,
  ...foodLogBodyValidation
];
