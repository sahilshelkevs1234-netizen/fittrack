import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { loadEnvironment } from '../src/config/serverConfig.js';
import { checkDatabase, readDatabaseConfig } from '../src/config/db.js';
import { applySchema, createDatabase, seedCatalogue } from '../database/tasks.js';
import { foodCatalogue, workoutCatalogue } from '../database/catalogue.js';
import { testDatabaseConfig } from './testDatabase.js';

const tables = [
  'users', 'user_profiles', 'fitness_goals', 'foods', 'food_logs',
  'water_logs', 'workouts', 'workout_logs', 'weight_history'
];

async function withRollback(pool, action) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await action(connection);
  } finally {
    try {
      await connection.rollback();
    } finally {
      connection.release();
    }
  }
}

async function addUser(connection, email = `test-${randomUUID()}@example.invalid`) {
  const [result] = await connection.execute(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
    ['Integration test', email, 'test-placeholder']
  );
  return result.insertId;
}

async function addProfile(connection, userId) {
  await connection.execute(
    'INSERT INTO user_profiles (user_id, age, gender, height_cm, current_weight_kg, activity_level) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, 30, 'Other', 175, 75, 'moderately_active']
  );
}

async function countForUser(connection, table, userId) {
  // Table names come only from the fixed list in this test.
  const [rows] = await connection.execute(`SELECT COUNT(*) AS total FROM ${table} WHERE user_id = ?`, [userId]);
  return Number(rows[0].total);
}

async function catalogueCounts(pool, table, column, names) {
  const placeholders = names.map(() => '?').join(', ');
  const [rows] = await pool.execute(
    `SELECT ${column} AS name, COUNT(*) AS total FROM ${table} WHERE ${column} IN (${placeholders}) GROUP BY ${column}`,
    names
  );
  return Object.fromEntries(rows.map(row => [row.name, Number(row.total)]));
}

test('MySQL 8 integration', async t => {
  const env = loadEnvironment();
  const config = testDatabaseConfig(readDatabaseConfig(env), env.DB_TEST_NAME || 'fittrack_test_db');
  await createDatabase(config);
  const pool = mysql.createPool(config);
  try {
    await checkDatabase(pool);
    await applySchema(pool);
    await seedCatalogue(pool);

    await t.test('all nine tables have primary keys', async () => {
      const [rows] = await pool.execute(
        "SELECT TABLE_NAME AS tableName FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = ? AND CONSTRAINT_TYPE = 'PRIMARY KEY'",
        [config.database]
      );
      for (const table of tables) assert.ok(rows.some(row => row.tableName === table), table);
    });

    await t.test('foreign keys have the expected deletion rules', async () => {
      const [rows] = await pool.execute(
        'SELECT CONSTRAINT_NAME AS name, DELETE_RULE AS deleteRule FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?',
        [config.database]
      );
      const rules = Object.fromEntries(rows.map(row => [row.name, row.deleteRule]));
      for (const name of ['fk_profiles_user', 'fk_goals_user', 'fk_food_logs_user', 'fk_water_logs_user', 'fk_workout_logs_user', 'fk_weight_history_user']) {
        assert.equal(rules[name], 'CASCADE', name);
      }
      assert.equal(rules.fk_food_logs_food, 'SET NULL');
      assert.equal(rules.fk_workout_logs_workout, 'SET NULL');
    });

    await t.test('email is unique', () => withRollback(pool, async connection => {
      const email = `test-${randomUUID()}@example.invalid`;
      await addUser(connection, email);
      await assert.rejects(addUser(connection, email), { code: 'ER_DUP_ENTRY' });
    }));

    await t.test('a user can have only one profile', () => withRollback(pool, async connection => {
      const userId = await addUser(connection);
      await addProfile(connection, userId);
      await assert.rejects(addProfile(connection, userId), { code: 'ER_DUP_ENTRY' });
    }));

    await t.test('food and workout seeds are repeatable', async () => {
      await seedCatalogue(pool);
      await seedCatalogue(pool);
      const foods = foodCatalogue.map(([name]) => name);
      const workouts = workoutCatalogue.map(([name]) => name);
      const foodCounts = await catalogueCounts(pool, 'foods', 'food_name', foods);
      const workoutCounts = await catalogueCounts(pool, 'workouts', 'workout_name', workouts);
      for (const name of foods) assert.equal(foodCounts[name], 1, name);
      for (const name of workouts) assert.equal(workoutCounts[name], 1, name);
    });

    await t.test('deleting a user removes dependent records', () => withRollback(pool, async connection => {
      const userId = await addUser(connection);
      await addProfile(connection, userId);
      await connection.execute('INSERT INTO fitness_goals (user_id, goal_type, start_date) VALUES (?, ?, ?)', [userId, 'weight_loss', '2026-01-01']);
      await connection.execute('INSERT INTO food_logs (user_id, food_name_snapshot, meal_type, quantity_grams, total_calories, log_date) VALUES (?, ?, ?, ?, ?, ?)', [userId, 'Sample', 'lunch', 100, 100, '2026-01-01']);
      await connection.execute('INSERT INTO water_logs (user_id, amount_ml, log_date) VALUES (?, ?, ?)', [userId, 250, '2026-01-01']);
      await connection.execute('INSERT INTO workout_logs (user_id, workout_name_snapshot, activity_type, duration_minutes, log_date) VALUES (?, ?, ?, ?, ?)', [userId, 'Walk', 'Cardio', 20, '2026-01-01']);
      await connection.execute('INSERT INTO weight_history (user_id, weight_kg, recorded_date) VALUES (?, ?, ?)', [userId, 75, '2026-01-01']);
      const dependentTables = ['user_profiles', 'fitness_goals', 'food_logs', 'water_logs', 'workout_logs', 'weight_history'];
      for (const table of dependentTables) assert.equal(await countForUser(connection, table, userId), 1);
      await connection.execute('DELETE FROM users WHERE id = ?', [userId]);
      for (const table of dependentTables) assert.equal(await countForUser(connection, table, userId), 0);
    }));

    await t.test('deleting a food preserves its log and snapshot', () => withRollback(pool, async connection => {
      const userId = await addUser(connection);
      const [food] = await connection.execute('INSERT INTO foods (food_name, calories_per_100g, category) VALUES (?, ?, ?)', [`Test food ${randomUUID()}`, 100, 'Test']);
      const [log] = await connection.execute('INSERT INTO food_logs (user_id, food_id, food_name_snapshot, meal_type, quantity_grams, total_calories, log_date) VALUES (?, ?, ?, ?, ?, ?, ?)', [userId, food.insertId, 'Food snapshot', 'lunch', 100, 100, '2026-01-01']);
      await connection.execute('DELETE FROM foods WHERE id = ?', [food.insertId]);
      const [rows] = await connection.execute('SELECT food_id, food_name_snapshot FROM food_logs WHERE id = ?', [log.insertId]);
      assert.deepEqual(rows[0], { food_id: null, food_name_snapshot: 'Food snapshot' });
    }));

    await t.test('deleting a workout preserves its log and snapshot', () => withRollback(pool, async connection => {
      const userId = await addUser(connection);
      const [workout] = await connection.execute('INSERT INTO workouts (workout_name, activity_type) VALUES (?, ?)', [`Test workout ${randomUUID()}`, 'Cardio']);
      const [log] = await connection.execute('INSERT INTO workout_logs (user_id, workout_id, workout_name_snapshot, activity_type, duration_minutes, log_date) VALUES (?, ?, ?, ?, ?, ?)', [userId, workout.insertId, 'Workout snapshot', 'Cardio', 20, '2026-01-01']);
      await connection.execute('DELETE FROM workouts WHERE id = ?', [workout.insertId]);
      const [rows] = await connection.execute('SELECT workout_id, workout_name_snapshot FROM workout_logs WHERE id = ?', [log.insertId]);
      assert.deepEqual(rows[0], { workout_id: null, workout_name_snapshot: 'Workout snapshot' });
    }));
  } finally {
    await pool.end();
  }
});
