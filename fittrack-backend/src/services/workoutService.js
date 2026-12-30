function toWorkoutResponse(row) {
  return {
    id: row.id,
    workout_name: row.workout_name,
    activity_type: row.activity_type
  };
}

function escapeLikePattern(value) {
  return value
    .replaceAll('|', '||')
    .replaceAll('%', '|%')
    .replaceAll('_', '|_');
}

export async function listWorkouts(pool, { search = '', activityType = '' } = {}) {
  const conditions = [];
  const params = [];

  const term = typeof search === 'string' ? search.trim() : '';
  if (term) {
    conditions.push("LOWER(workout_name) LIKE LOWER(?) ESCAPE '|'");
    params.push(`%${escapeLikePattern(term)}%`);
  }

  const category = typeof activityType === 'string' ? activityType.trim() : '';
  if (category) {
    conditions.push('LOWER(activity_type) = LOWER(?)');
    params.push(category);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute(
    `SELECT id, workout_name, activity_type
     FROM workouts
     ${whereClause}
     ORDER BY workout_name ASC`,
    params
  );

  return rows.map(toWorkoutResponse);
}

export async function findWorkoutById(pool, workoutId) {
  const [rows] = await pool.execute(
    `SELECT id, workout_name, activity_type
     FROM workouts
     WHERE id = ?
     LIMIT 1`,
    [workoutId]
  );
  return rows[0] ?? null;
}
