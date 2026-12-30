function toProfileResponse(row) {
  if (!row) return null;
  return {
    id: row.id,
    age: Number(row.age),
    gender: row.gender,
    height: Number(row.height_cm),
    weight: Number(row.current_weight_kg),
    activity_level: row.activity_level,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export async function getProfileByUserId(pool, userId) {
  const [rows] = await pool.execute(
    `SELECT id, age, gender, height_cm, current_weight_kg, activity_level, created_at, updated_at
     FROM user_profiles
     WHERE user_id = ?
     LIMIT 1`,
    [userId]
  );

  return toProfileResponse(rows[0]);
}

export async function upsertProfile(pool, userId, { age, gender, height, weight, activity_level }) {
  const [result] = await pool.execute(
    `INSERT INTO user_profiles (user_id, age, gender, height_cm, current_weight_kg, activity_level)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       age = VALUES(age),
       gender = VALUES(gender),
       height_cm = VALUES(height_cm),
       current_weight_kg = VALUES(current_weight_kg),
       activity_level = VALUES(activity_level)`,
    [userId, age, gender, height, weight, activity_level]
  );

  const profile = await getProfileByUserId(pool, userId);
  return {
    profile,
    created: result.affectedRows === 1
  };
}
