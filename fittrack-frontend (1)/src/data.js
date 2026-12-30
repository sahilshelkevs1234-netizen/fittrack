export const meals = ['Breakfast', 'Lunch', 'Evening Snacks', 'Dinner'];
export const goals = [
  { name: 'Weight Loss', description: 'Build a steady calorie deficit.', adjustment: -300 },
  { name: 'Weight Maintenance', description: 'Keep a balanced daily routine.', adjustment: 0 },
  { name: 'Weight Gain', description: 'Support gradual weight gain.', adjustment: 300 }
];
export function localDate(date = new Date()) {
  const year = date.getFullYear();
  return year + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}
export function daysAgo(n, baseDate) {
  const date = baseDate ? new Date(baseDate + 'T12:00:00') : new Date();
  date.setDate(date.getDate() - n);
  return localDate(date);
}
export function makeDemo() {
  const today = localDate();
  const food = [
    ['Breakfast', 'Oats & banana', '1 bowl', 420],
    ['Lunch', 'Grilled chicken rice', '1 plate', 680],
    ['Evening Snacks', 'Apple', '1 medium', 180],
    ['Dinner', 'Paneer salad', '1 bowl', 340]
  ].map(([meal, name, quantity, calories], i) => ({ id: 'seed' + i, date: today, meal, name, quantity, calories }));
  const history = [1740, 1810, 1770, 1900, 1840, 1760].map((calories, i) => ({
    date: daysAgo(6 - i), calories, weight: 76.4 - i * 0.1, water: [2.1, 2.5, 2.2, 2.8, 2.4, 2.7][i], workout: [30, 45, 0, 35, 30, 40][i]
  }));
  return migrateData({
    profile: { name: 'Sahil Shelke', email: 'sahil@example.com', age: 28, gender: 'Male', height: 175, weight: 75.8, activity: 'Moderately active', goal: 'Weight Loss' },
    food, water: { [today]: 1.8 },
    workouts: [{ id: 'workout1', date: today, name: 'Morning strength', type: 'Strength', duration: 30 }],
    weights: [...history.map(({ date, weight }) => ({ date, weight })), { date: today, weight: 75.8 }],
    history
  });
}
// Older demos stored past days as totals. Convert them to editable records once.
export function migrateData(saved) {
  if (saved.schemaVersion === 2) return saved;
  const { history = [], ...rest } = saved;
  const food = [...(saved.food || [])];
  const workouts = [...(saved.workouts || [])];
  const weights = [...(saved.weights || [])];
  const water = { ...saved.water };
  for (const day of history) {
    if (day.calories > 0 && !food.some(f => f.date === day.date)) {
      food.push({ id: 'history-food-' + day.date, date: day.date, meal: 'Lunch', name: 'Daily total (sample)', quantity: 'Daily summary', calories: day.calories });
    }
    if (day.workout > 0 && !workouts.some(w => w.date === day.date)) {
      workouts.push({ id: 'history-workout-' + day.date, date: day.date, name: 'Activity (sample)', type: 'Other', duration: day.workout });
    }
    if (day.water != null && water[day.date] == null) water[day.date] = day.water;
    if (day.weight != null && !weights.some(w => w.date === day.date)) weights.push({ date: day.date, weight: day.weight });
  }
  const profile = { ...saved.profile };
  delete profile.demoTarget;
  return { ...rest, schemaVersion: 2, profile, food, workouts, weights, water };
}
export const activityFactors = { Sedentary: 1.2, 'Lightly active': 1.375, 'Moderately active': 1.55, 'Very active': 1.725 };
export function estimateBmr(profile) {
  // Mifflin–St Jeor. Use the midpoint of the two constants when unspecified.
  const coefficient = profile.gender === 'Male' ? 5 : profile.gender === 'Female' ? -161 : -78;
  return 10 * Number(profile.weight) + 6.25 * Number(profile.height) - 5 * Number(profile.age) + coefficient;
}
export function calorieTarget(profile) {
  const base = estimateBmr(profile);
  const adjustment = goals.find(g => g.name === profile.goal)?.adjustment || 0;
  return Math.max(1200, Math.round((base * (activityFactors[profile.activity] || 1.2) + adjustment) / 50) * 50);
}
export const sumCalories = entries => entries.reduce((sum, entry) => sum + Number(entry.calories), 0);
export const formatNumber = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 3 });
export const makeId = () => globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
export function removeEntry(data, collection, id) {
  const entry = data[collection].find(item => item.id === id);
  if (!entry) return data;
  return {
    ...data,
    [collection]: data[collection].filter(item => item.id !== id),
    deleted: { ...data.deleted, [collection]: [...(data.deleted?.[collection] || []), entry] }
  };
}
export function restoreEntry(data, collection) {
  const deleted = data.deleted?.[collection] || [];
  if (!deleted.length) return data;
  return {
    ...data,
    [collection]: [...data[collection], deleted[deleted.length - 1]],
    deleted: { ...data.deleted, [collection]: deleted.slice(0, -1) }
  };
}
export const displayDate = date => new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
export function weekData(data) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = daysAgo(6 - i);
    const entries = data.food.filter(f => f.date === date);
    const sessions = data.workouts.filter(w => w.date === date);
    return {
      date, label: new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }),
      calories: sumCalories(entries),
      hasFood: entries.length > 0,
      weight: data.weights.find(w => w.date === date)?.weight ?? null,
      water: data.water[date] ?? 0,
      hasWater: data.water[date] != null,
      workout: sessions.reduce((s, w) => s + Number(w.duration), 0)
    };
  });
}
