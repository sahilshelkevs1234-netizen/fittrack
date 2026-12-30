import { body, param, query } from 'express-validator';

// Matches workout_logs.duration_minutes INT UNSIGNED CHECK (duration_minutes > 0) in database/schema.sql.
const MAX_DURATION_MINUTES = 4294967295;

export const workoutSearchValidation = [
  query('search')
    .optional()
    .isString().withMessage('Search query must be a string')
    .isLength({ max: 100 }).withMessage('Search query must be at most 100 characters'),
  query('activity_type')
    .optional()
    .isString().withMessage('Activity type must be a string')
    .isLength({ max: 40 }).withMessage('Activity type must be at most 40 characters'),
  query('category')
    .optional()
    .isString().withMessage('Category must be a string')
    .isLength({ max: 40 }).withMessage('Category must be at most 40 characters')
];

export const listWorkoutLogsValidation = [
  query('date')
    .optional()
    .isString().withMessage('Date must be a string')
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Date must be a valid calendar date')
];

const workoutLogBodyValidation = [
  body('workout_id')
    .custom(value => typeof value !== 'boolean').withMessage('Workout ID must be a positive integer')
    .isInt({ min: 1 }).withMessage('Workout ID must be a positive integer')
    .toInt(),
  body('duration_minutes')
    .custom(value => typeof value !== 'boolean').withMessage(`Duration must be an integer between 1 and ${MAX_DURATION_MINUTES} minutes`)
    .isInt({ min: 1, max: MAX_DURATION_MINUTES }).withMessage(`Duration must be an integer between 1 and ${MAX_DURATION_MINUTES} minutes`)
    .toInt(),
  body('log_date')
    .isString().withMessage('Log date is required')
    .trim()
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Log date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Log date must be a valid calendar date')
];

export const workoutLogIdValidation = [
  param('id')
    .isInt({ min: 1 }).withMessage('Workout log ID must be a positive integer')
    .toInt()
];

export const createWorkoutLogValidation = workoutLogBodyValidation;

export const updateWorkoutLogValidation = [
  ...workoutLogIdValidation,
  ...workoutLogBodyValidation
];
