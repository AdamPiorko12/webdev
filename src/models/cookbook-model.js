/**
 * All SQL for the personal cookbook: saved_recipes, tags and
 * saved_recipe_tags. Every query is parameterised and every query
 * includes the user's id, so a user can only ever read or change their
 * own rows. Asking for someone else's recipe behaves exactly like asking
 * for one that does not exist.
 */
const db = require('../db/connection');

/**
 * Sort options for the cookbook. The ORDER BY text comes only from this
 * fixed list (never from the request), because column names cannot be
 * passed as ? parameters. Unrated recipes always go last.
 */
const SORTS = {
  updated: 'sr.updated_at DESC, sr.id DESC',
  added: 'sr.created_at DESC, sr.id DESC',
  'name-asc': 'sr.meal_name COLLATE NOCASE ASC',
  'name-desc': 'sr.meal_name COLLATE NOCASE DESC',
  'rating-desc': 'sr.rating IS NULL, sr.rating DESC, sr.updated_at DESC',
  'rating-asc': 'sr.rating IS NULL, sr.rating ASC, sr.updated_at DESC',
};

/** Escapes % and _ so a search for "50%" matches the text "50%" literally. */
function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

const statements = {
  countByUser: db.prepare('SELECT COUNT(*) AS total FROM saved_recipes WHERE user_id = ?'),
  statusCounts: db.prepare(
    'SELECT status, COUNT(*) AS count FROM saved_recipes WHERE user_id = ? GROUP BY status'
  ),
  categoryCounts: db.prepare(
    `SELECT category AS name, COUNT(*) AS count FROM saved_recipes
     WHERE user_id = ? AND category IS NOT NULL AND category <> ''
     GROUP BY category COLLATE NOCASE ORDER BY category COLLATE NOCASE`
  ),
  areaCounts: db.prepare(
    `SELECT area AS name, COUNT(*) AS count FROM saved_recipes
     WHERE user_id = ? AND area IS NOT NULL AND area <> ''
     GROUP BY area COLLATE NOCASE ORDER BY area COLLATE NOCASE`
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
  SORT_OPTIONS: Object.keys(SORTS),
  findById,

  /**
   * The user's saved recipes, optionally filtered and sorted.
   *   filters: { q, status, minRating, unrated, tag, category, area, sort }
   * Every filter is optional and they combine with AND. The SQL is built
   * from fixed pieces; every user value is passed as a ? parameter.
   */
  listByUser(userId, filters = {}) {
    const where = ['sr.user_id = ?'];
    const params = [userId];

    if (filters.q) {
      where.push("(sr.meal_name LIKE ? ESCAPE '\\' OR sr.notes LIKE ? ESCAPE '\\')");
      params.push(likePattern(filters.q), likePattern(filters.q));
    }
    if (filters.status) {
      where.push('sr.status = ?');
      params.push(filters.status);
    }
    if (filters.unrated) {
      where.push('sr.rating IS NULL');
    } else if (filters.minRating) {
      where.push('sr.rating >= ?');
      params.push(filters.minRating);
    }
    if (filters.category) {
      where.push('sr.category = ? COLLATE NOCASE');
      params.push(filters.category);
    }
    if (filters.area) {
      where.push('sr.area = ? COLLATE NOCASE');
      params.push(filters.area);
    }
    if (filters.tag) {
      where.push(`sr.id IN (
        SELECT srt.saved_recipe_id FROM saved_recipe_tags srt
        JOIN tags t ON t.id = srt.tag_id
        WHERE t.user_id = ? AND t.name = ?)`);
      params.push(userId, filters.tag);
    }

    const orderBy = SORTS[filters.sort] || SORTS.updated;
    const rows = db
      .prepare(`SELECT sr.* FROM saved_recipes sr WHERE ${where.join(' AND ')} ORDER BY ${orderBy}`)
      .all(...params);

    const tagsByRecipe = new Map();
    for (const { saved_recipe_id: recipeId, name } of statements.tagsForUser.all(userId)) {
      if (!tagsByRecipe.has(recipeId)) tagsByRecipe.set(recipeId, []);
      tagsByRecipe.get(recipeId).push(name);
    }
    return rows.map((row) => toSavedRecipe(row, tagsByRecipe.get(row.id) || []));
  },

  /** How many recipes the user has saved in total. */
  countByUser(userId) {
    return Number(statements.countByUser.get(userId).total);
  },

  /**
   * Values the user can filter by, with counts, for the filter menus:
   * statuses, categories, cuisines and tags in their own cookbook.
   */
  facets(userId) {
    const toCounts = (rows) => rows.map(({ name, count }) => ({ name, count: Number(count) }));
    const statuses = { want_to_cook: 0, tried: 0, favourite: 0 };
    for (const { status, count } of statements.statusCounts.all(userId)) {
      statuses[status] = Number(count);
    }
    return {
      total: this.countByUser(userId),
      statuses,
      categories: toCounts(statements.categoryCounts.all(userId)),
      areas: toCounts(statements.areaCounts.all(userId)),
      tags: this.tagCounts(userId),
    };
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
