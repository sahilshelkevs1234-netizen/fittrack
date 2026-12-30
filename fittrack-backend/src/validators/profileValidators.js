import { body } from 'express-validator';

export const ACTIVITY_LEVELS = [
  'sedentary',
  'lightly_active',
  'moderately_active',
  'very_active'
];

export const upsertProfileValidation = [
  body('age')
    .custom(value => typeof value !== 'boolean').withMessage('Age must be an integer between 18 and 120')
    .isInt({ min: 18, max: 120 }).withMessage('Age must be an integer between 18 and 120')
    .toInt(),
  body('gender')
    .isString().withMessage('Gender is required')
    .trim()
    .isLength({ min: 1, max: 40 }).withMessage('Gender must be between 1 and 40 characters'),
  body('height')
    .custom(value => typeof value !== 'boolean').withMessage('Height must be a positive number up to 999.99 cm')
    .isFloat({ gt: 0, max: 999.99 }).withMessage('Height must be a positive number up to 999.99 cm')
    .toFloat(),
  body('weight')
    .custom(value => typeof value !== 'boolean').withMessage('Weight must be a positive number up to 9999.99 kg')
    .isFloat({ gt: 0, max: 9999.99 }).withMessage('Weight must be a positive number up to 9999.99 kg')
    .toFloat(),
  body('activity_level')
    .isString().withMessage('Activity level is required')
    .trim()
    .isIn(ACTIVITY_LEVELS).withMessage(`Activity level must be one of: ${ACTIVITY_LEVELS.join(', ')}`)
];
