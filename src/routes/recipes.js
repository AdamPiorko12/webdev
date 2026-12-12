/**
 * Public recipe API: /api/recipes (no login needed)
 *
 *   GET /options      categories and cuisines for the filter menus
 *   GET /search       search and filter, any combination of:
 *        q=pasta&type=name             recipe name
 *        q=chicken,garlic&type=ingredient   1 to 3 ingredients (all must match)
 *        category=Seafood              one category
 *        cuisine=Italian               one cuisine
 *        sort=relevance|name-asc|name-desc
 *   GET /random       one random recipe
 *   GET /:id          one recipe with full details
 *
 * Express 5 passes errors thrown in async handlers (e.g. HttpError from
 * the mealdb service) to the central error handler automatically.
 */
const express = require('express');
const mealdb = require('../services/mealdb');
const HttpError = require('../utils/http-error');
const { clean } = require('../utils/validation');
const { searchLimiter } = require('../middleware/security');

const router = express.Router();

const SEARCH_TYPES = ['name', 'ingredient'];
// Letters (any language), numbers, spaces and a few punctuation marks
// that appear in recipe and ingredient names, e.g. "Pad Thai", "Gruyère".
const SEARCH_PATTERN = /^[\p{L}\p{N} '’&,.-]+$/u;
const SEARCH_MAX_LENGTH = 60;
const MAX_INGREDIENTS = 3;
const ID_PATTERN = /^\d{1,10}$/;

/** Case-insensitive lookup in a list; returns the list's own spelling or null. */
function findInList(list, value, getName = (item) => item) {
  const wanted = value.toLowerCase();
  return list.find((item) => getName(item).toLowerCase() === wanted) || null;
}

router.get('/options', async (req, res) => {
  const [categories, cuisines] = await Promise.all([mealdb.listCategories(), mealdb.listCuisines()]);
  res.json({ categories, cuisines: cuisines.map((cuisine) => cuisine.name) });
});

router.get('/search', searchLimiter, async (req, res) => {
  const query = clean(req.query.q);
  const type = clean(req.query.type) || 'name';
  const categoryParam = clean(req.query.category);
  const cuisineParam = clean(req.query.cuisine);
  const sort = clean(req.query.sort) || 'relevance';

  if (!SEARCH_TYPES.includes(type)) {
    throw new HttpError(400, 'Search type must be "name" or "ingredient".');
  }
  if (!mealdb.SORT_OPTIONS.includes(sort)) {
    throw new HttpError(400, 'Sort must be relevance, name-asc or name-desc.');
  }
  if (!query && !categoryParam && !cuisineParam) {
    throw new HttpError(400, 'Enter a search, or choose a category or cuisine.');
  }
  if (query.length > SEARCH_MAX_LENGTH) {
    throw new HttpError(400, `Searches can be at most ${SEARCH_MAX_LENGTH} characters.`);
  }
  if (query && !SEARCH_PATTERN.test(query)) {
    throw new HttpError(400, "Searches can only contain letters, numbers, spaces and - ' & , .");
  }

  // Ingredient searches accept up to 3 ingredients separated by commas.
  const ingredients =
    type === 'ingredient'
      ? [...new Set(query.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean))]
      : [];
  if (ingredients.length > MAX_INGREDIENTS) {
    throw new HttpError(
      400,
      `Search for up to ${MAX_INGREDIENTS} ingredients at a time. Each one is a separate request to TheMealDB.`
    );
  }

  // Category and cuisine must be real TheMealDB values.
  let category = null;
  let cuisine = null;
  if (categoryParam) {
    category = findInList(await mealdb.listCategories(), categoryParam);
    if (!category) throw new HttpError(400, `"${categoryParam}" is not a known category.`);
  }
  if (cuisineParam) {
    cuisine = findInList(await mealdb.listCuisines(), cuisineParam, (item) => item.name);
    if (!cuisine) throw new HttpError(400, `"${cuisineParam}" is not a known cuisine.`);
  }

  const { recipes, notices } = await mealdb.advancedSearch({
    query,
    type,
    ingredients,
    category,
    cuisine,
    sort,
  });

  res.json({
    query,
    type,
    ingredients,
    category,
    cuisine: cuisine ? cuisine.name : null,
    sort,
    count: recipes.length,
    notices,
    recipes,
  });
});

// Must be defined before /:id, otherwise "random" would be treated as an id.
router.get('/random', async (req, res) => {
  const recipe = await mealdb.getRandomRecipe();
  if (!recipe) throw new HttpError(502, 'Could not get a random recipe. Please try again.');
  res.json({ recipe });
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!ID_PATTERN.test(id)) {
    throw new HttpError(400, 'Recipe id must be a number.');
  }

  const recipe = await mealdb.getRecipeById(id);
  if (!recipe) throw new HttpError(404, 'Recipe not found.');
  res.json({ recipe });
});

module.exports = router;
