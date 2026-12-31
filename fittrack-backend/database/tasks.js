import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { validateDatabaseName } from '../src/config/db.js';
import { foodCatalogue, workoutCatalogue } from './catalogue.js';

export async function createDatabase(config) {
  const name = validateDatabaseName(config.database);
  const { host, port, user, password, ssl } = config;
  const options = { host, port, user, password };
  if (ssl) options.ssl = ssl;
  const connection = await mysql.createConnection(options);
  try {
    await connection.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci', [name]);
  } finally {
    await connection.end();
  }
}

export async function applySchema(databasePool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  // This schema contains only individual CREATE TABLE statements.
  const statements = sql.split(';').map(statement => statement.trim()).filter(Boolean);
  for (const statement of statements) await databasePool.query(statement);
}

export async function applySessionsMigration(databasePool) {
  const sql = await readFile(new URL('./migrations/001_create_sessions.sql', import.meta.url), 'utf8');
  const statements = sql.split(';').map(statement => statement.trim()).filter(Boolean);
  for (const statement of statements) await databasePool.query(statement);
}

export async function seedCatalogue(databasePool) {
  const connection = await databasePool.getConnection();
  try {
    await connection.beginTransaction();
    for (const food of foodCatalogue) {
      await connection.execute(
        'INSERT INTO foods (food_name, calories_per_100g, category) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE food_name = foods.food_name',
        food
      );
    }
    for (const workout of workoutCatalogue) {
      await connection.execute(
        'INSERT INTO workouts (workout_name, activity_type) VALUES (?, ?) ON DUPLICATE KEY UPDATE workout_name = workouts.workout_name',
        workout
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
