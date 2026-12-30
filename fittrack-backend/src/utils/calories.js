export const MAX_TOTAL_CALORIES = 99999999.99;

const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725
};

const GOAL_ADJUSTMENTS = {
  weight_loss: -500,
  weight_maintenance: 0,
  weight_gain: 300
};

export function calculateCalories(caloriesPer100g, quantityGrams) {
  const raw = Number(caloriesPer100g) * Number(quantityGrams);
  return Math.round(raw + Number.EPSILON) / 100;
}

export function roundCalories(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Rule-based daily calorie target estimate (Mifflin-St Jeor).
 * Returns null if profile or active goal is missing. Estimate only, not medical advice.
 */
export function estimateDailyCalorieTarget(profile, activeGoal) {
  if (!profile || !activeGoal) return null;

  const multiplier = ACTIVITY_MULTIPLIERS[profile.activity_level];
  const adjustment = GOAL_ADJUSTMENTS[activeGoal.goal_type];
  if (!multiplier || adjustment === undefined) return null;

  const normalizedGender = String(profile.gender ?? '').trim().toLowerCase();
  const genderOffset = normalizedGender === 'male'
    ? 5
    : normalizedGender === 'female'
      ? -161
      : -78;

  const bmr = (10 * profile.weight) + (6.25 * profile.height) - (5 * profile.age) + genderOffset;
  const tdee = bmr * multiplier;
  return Math.max(1200, Math.round(tdee + adjustment));
}
