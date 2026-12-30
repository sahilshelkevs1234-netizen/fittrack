import { body, param } from 'express-validator';

// Matches the existing fitness_goals.goal_type ENUM in database/schema.sql.
export const GOAL_TYPES = [
  'weight_loss',
  'weight_maintenance',
  'weight_gain'
];

const goalBodyValidation = [
  body('goal_type')
    .isString().withMessage('Goal type is required')
    .trim()
    .isIn(GOAL_TYPES).withMessage(`Goal type must be one of: ${GOAL_TYPES.join(', ')}`),
  body('target_weight')
    .optional({ values: 'null' })
    .custom(value => typeof value !== 'boolean').withMessage('Target weight must be a positive number up to 9999.99 kg')
    .isFloat({ gt: 0, max: 9999.99 }).withMessage('Target weight must be a positive number up to 9999.99 kg')
    .toFloat(),
  body('start_date')
    .isString().withMessage('Start date is required')
    .trim()
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Start date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Start date must be a valid calendar date')
];

export const goalIdValidation = [
  param('id')
    .isInt({ min: 1 }).withMessage('Goal ID must be a positive integer')
    .toInt()
];

export const createGoalValidation = goalBodyValidation;

export const updateGoalValidation = [
  ...goalIdValidation,
  ...goalBodyValidation
];

export const activateGoalValidation = [
  ...goalIdValidation,
  body('is_active')
    .isBoolean({ strict: true }).withMessage('is_active must be a boolean')
];
