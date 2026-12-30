import { body, param, query } from 'express-validator';

// Matches water_logs.amount_ml INT UNSIGNED CHECK (amount_ml > 0) in database/schema.sql.
const MAX_WATER_ML = 4294967295;

export const listWaterLogsValidation = [
  query('date')
    .optional()
    .isString().withMessage('Date must be a string')
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Date must be a valid calendar date')
];

const waterLogBodyValidation = [
  body('amount_ml')
    .custom(value => typeof value !== 'boolean').withMessage(`Amount must be an integer between 1 and ${MAX_WATER_ML} ml`)
    .isInt({ min: 1, max: MAX_WATER_ML }).withMessage(`Amount must be an integer between 1 and ${MAX_WATER_ML} ml`)
    .toInt(),
  body('log_date')
    .isString().withMessage('Log date is required')
    .trim()
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Log date must use YYYY-MM-DD format')
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Log date must be a valid calendar date')
];

export const waterLogIdValidation = [
  param('id')
    .isInt({ min: 1 }).withMessage('Water log ID must be a positive integer')
    .toInt()
];

export const createWaterLogValidation = waterLogBodyValidation;

export const updateWaterLogValidation = [
  ...waterLogIdValidation,
  ...waterLogBodyValidation
];
