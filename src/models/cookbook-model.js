/**
 * All SQL for the personal cookbook: saved_recipes, tags and
 * saved_recipe_tags. Every query is parameterised and every query
 * includes the user's id, so a user can only ever read or change their
 * own rows. Asking for someone else's recipe behaves exactly like asking
 * for one that does not exist.
 */
const db = require('../db/connection');

const statements = {
  listByUser: db.prepare(
    `SELECT * FROM saved_recipes WHERE user_id = ?
     ORDER BY updated_at DESC, id DESC`
  ),
  findById: db.prepare('SELECT * FROM saved_recipes WHERE id = ? AND user_id = ?'),
  findByMealId: db.prepare('SELECT * FROM saved_recipes WHERE meal_id = ? AND user_id = ?'),
  create: db.prepare(
    `INSERT INTO saved_recipes (user_id, meal_id, meal_name, meal_thumb, category, area, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ),
  update: db.prepare(
    `UPDATE saved_recipes
     SET notes = ?, rating = ?, status = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ),
  touch: db.prepare(
    "UPDATE saved_recipes SET updated_at = datetime('now') WHERE id = ? AND user_id = ?"
  ),
  remove: db.prepare('DELETE FROM saved_recipes WHERE id = ? AND user_id = ?'),

  // Tags
  tagsForUser: db.prepare(
    `SELECT srt.saved_recipe_id, t.name
     FROM saved_recipe_tags srt
     JOIN tags t ON t.id = srt.tag_id
     WHERE t.user_id = ?
     ORDER BY t.name COLLATE NOCASE`
  ),
  tagsForRecipe: db.prepare(
    `SELECT t.name FROM saved_recipe_tags srt
     JOIN tags t ON t.id = srt.tag_id
     WHERE srt.saved_recipe_id = ? AND t.user_id = ?
     ORDER BY t.name COLLATE NOCASE`
  ),
  tagCounts: db.prepare(
    `SELECT t.name, COUNT(srt.saved_recipe_id) AS count
     FROM tags t
     JOIN saved_recipe_tags srt ON srt.tag_id = t.id
     WHERE t.user_id = ?
     GROUP BY t.id
     ORDER BY t.name COLLATE NOCASE`
  ),
  insertTag: db.prepare('INSERT INTO tags (user_id, name) VALUES (?, ?) ON CONFLICT DO NOTHING'),
  findTag: db.prepare('SELECT id FROM tags WHERE user_id = ? AND name = ?'),
  clearRecipeTags: db.prepare('DELETE FROM saved_recipe_tags WHERE saved_recipe_id = ?'),
  linkTag: db.prepare('INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (?, ?)'),
  // Tags no longer used by any of this user's recipes are removed.
  removeUnusedTags: db.prepare(
    `DELETE FROM tags WHERE user_id = ?
     AND id NOT IN (SELECT tag_id FROM saved_recipe_tags)`
  ),
};

/**
 * Runs `work` inside a database transaction: either every change in it
 * is saved, or (if anything throws) none of them are.
 */
function transaction(work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Converts a database row into the shape sent to the browser. */
function toSavedRecipe(row, tags = []) {
  if (!row) return null;
  return {
    id: row.id,
    mealId: row.meal_id,
    name: row.meal_name,
    thumb: row.meal_thumb || '',
    category: row.category || '',
    area: row.area || '',
    notes: row.notes || '',
    rating: row.rating === null ? null : Number(row.rating),
    status: row.status,
    tags,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function findById(id, userId) {
  const row = statements.findById.get(id, userId);
  if (!row) return null;
  const tags = statements.tagsForRecipe.all(id, userId).map((t) => t.name);
  return toSavedRecipe(row, tags);
}

module.exports = {
  findById,

  /** Every recipe in the user's cookbook, most recently changed first. */
  listByUser(userId) {
    const tagsByRecipe = new Map();
    for (const { saved_recipe_id: recipeId, name } of statements.tagsForUser.all(userId)) {
      if (!tagsByRecipe.has(recipeId)) tagsByRecipe.set(recipeId, []);
      tagsByRecipe.get(recipeId).push(name);
    }
    return statements.listByUser
      .all(userId)
      .map((row) => toSavedRecipe(row, tagsByRecipe.get(row.id) || []));
  },

  findByMealId(mealId, userId) {
    const row = statements.findByMealId.get(mealId, userId);
    return row ? findById(row.id, userId) : null;
  },

  /** Each tag the user has used, with how many recipes use it. */
  tagCounts(userId) {
    return statements.tagCounts.all(userId).map(({ name, count }) => ({ name, count: Number(count) }));
  },

  /**
   * Saves a recipe snapshot (from TheMealDB) to the user's cookbook.
   * Returns the new saved recipe.
   */
  create(userId, recipe, status = 'want_to_cook') {
    const result = statements.create.run(
      userId,
      recipe.id,
      recipe.name,
      recipe.thumb || null,
      recipe.category || null,
      recipe.area || null,
      status
    );
    return findById(Number(result.lastInsertRowid), userId);
  },

  /**
   * Updates notes, rating, status and (optionally) tags in one transaction.
   * `changes` holds the complete new values; `tags` may be undefined to
   * leave tags unchanged. Returns the updated recipe, or null if not found.
   */
  update(id, userId, { notes, rating, status, tags }) {
    return transaction(() => {
      const result = statements.update.run(notes || null, rating, status, id, userId);
      if (result.changes === 0) return null;

      if (tags !== undefined) {
        statements.clearRecipeTags.run(id);
        for (const name of tags) {
          statements.insertTag.run(userId, name);
          const tag = statements.findTag.get(userId, name);
          statements.linkTag.run(id, tag.id);
        }
        statements.removeUnusedTags.run(userId);
      }
      return findById(id, userId);
    });
  },

  /** Deletes one saved recipe (its tag links go too, via ON DELETE CASCADE). */
  remove(id, userId) {
    return transaction(() => {
      const result = statements.remove.run(id, userId);
      if (result.changes > 0) statements.removeUnusedTags.run(userId);
      return result.changes > 0;
    });
  },
};
