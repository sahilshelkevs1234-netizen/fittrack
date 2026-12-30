function toFoodResponse(row) {
  return {
    id: row.id,
    food_name: row.food_name,
    calories_per_100g: Number(row.calories_per_100g),
    category: row.category
  };
}

function escapeLikePattern(value) {
  return value
    .replaceAll('|', '||')
    .replaceAll('%', '|%')
    .replaceAll('_', '|_');
}

export async function listFoods(pool, search = '') {
  const term = typeof search === 'string' ? search.trim() : '';

  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`;
    const [rows] = await pool.execute(
      `SELECT id, food_name, calories_per_100g, category
       FROM foods
       WHERE LOWER(food_name) LIKE LOWER(?) ESCAPE '|'
       ORDER BY food_name ASC`,
      [pattern]
    );
    return rows.map(toFoodResponse);
  }

  const [rows] = await pool.execute(
    `SELECT id, food_name, calories_per_100g, category
     FROM foods
     ORDER BY food_name ASC`
  );
  return rows.map(toFoodResponse);
}

export async function findFoodById(pool, foodId) {
  const [rows] = await pool.execute(
    `SELECT id, food_name, calories_per_100g, category
     FROM foods
     WHERE id = ?
     LIMIT 1`,
    [foodId]
  );
  return rows[0] ?? null;
}
