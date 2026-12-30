import test from 'node:test';
import assert from 'node:assert/strict';
import { activityFactors, calorieTarget, estimateBmr, makeDemo, migrateData, localDate, daysAgo, sumCalories, weekData, removeEntry, restoreEntry, formatNumber } from '../src/data.js';

const profile = { age:28, height:175, weight:75.8, gender:'Male', activity:'Moderately active', goal:'Weight Loss' };

test('BMR, activity, goal adjustment and rounding use profile values', () => {
  assert.equal(estimateBmr(profile), 1716.75);
  assert.equal(estimateBmr({...profile, gender:'Female'}), 1550.75);
  assert.equal(estimateBmr({...profile, gender:'Other / prefer not to say'}), 1633.75);
  for (const [activity, factor] of Object.entries(activityFactors)) {
    assert.equal(calorieTarget({...profile, activity, goal:'Weight Maintenance'}), Math.max(1200, Math.round(1716.75 * factor / 50) * 50));
  }
  assert.equal(calorieTarget({...profile, demoTarget:2000}), 2350);
  assert.equal(calorieTarget({...profile, goal:'Weight Gain'}), 2950);
});

test('demo data has seven consistent local days and correct totals', () => {
  const data = makeDemo();
  const week = weekData(data);
  assert.equal(week.length, 7);
  assert.equal(week[0].date, daysAgo(6));
  assert.equal(week[6].date, localDate());
  assert.equal(week[6].calories, 1620);
  assert.equal(week[6].water, 1.8);
  assert.equal(week[6].workout, 30);
  assert.equal(week[0].calories, 1740);
  assert.equal(sumCalories(data.food.filter(f => f.date === localDate())), 1620);
});

test('legacy summaries migrate once and deleting the final entry does not restore totals', () => {
  const date = daysAgo(1);
  const legacy = { profile:{...profile, demoTarget:2000}, food:[], workouts:[], weights:[], water:{}, history:[{date, calories:900, workout:25, water:2, weight:76}] };
  const migrated = migrateData(legacy);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.profile.demoTarget, undefined);
  assert.deepEqual(migrateData(migrated), migrated);
  assert.equal(weekData(migrated)[5].calories, 900);
  const removed = removeEntry(migrated, 'food', migrated.food[0].id);
  assert.equal(weekData(removed)[5].calories, 0);
  assert.equal(weekData(restoreEntry(removed, 'food'))[5].calories, 900);
  const noWorkout = removeEntry(migrated, 'workouts', migrated.workouts[0].id);
  assert.equal(weekData(noWorkout)[5].workout, 0);
  assert.equal(weekData(restoreEntry(noWorkout, 'workouts'))[5].workout, 25);
});

test('food edits, water and workouts aggregate by date', () => {
  const data = makeDemo();
  const today = localDate();
  const updated = {...data, food:[...data.food, {id:'new', date:today, calories:100}], water:{...data.water, [today]:2.3}, workouts:[...data.workouts, {id:'new-workout', date:today, duration:20}]};
  assert.equal(weekData(updated)[6].calories, 1720);
  assert.equal(weekData(updated)[6].water, 2.3);
  assert.equal(weekData(updated)[6].workout, 50);
  updated.food = updated.food.map(f => f.id === 'new' ? {...f, calories:150} : f);
  assert.equal(weekData(updated)[6].calories, 1770);
});

test('unlogged days remain distinguishable from zero-calorie entries', () => {
  const data = {...makeDemo(), food:[], water:{}, workouts:[], weights:[]};
  assert.equal(weekData(data)[6].hasFood, false);
  assert.equal(weekData(data)[6].hasWater, false);
  data.food.push({id:'zero', date:localDate(), calories:0});
  data.water[localDate()] = 0.25;
  assert.equal(weekData(data)[6].hasFood, true);
  assert.equal(weekData(data)[6].water, 0.25);
  assert.equal(formatNumber(0.25), '0.25');
});
