/**
 * Public recipe API: /api/recipes (no login needed)
 *
 *   GET /search?q=pasta&type=name         recipes by name
 *   GET /search?q=garlic&type=ingredient  recipes using an ingredient
 *   GET /random                           one random recipe
 *   GET /:id                              one recipe with full details
 *
 * Express 5 passes errors thrown in async handlers (e.g. HttpError from
 * the mealdb service) to the central error handler automatically.
 */
const express = require('express');
const mealdb = require('../services/mealdb');
const HttpError = require('../utils/http-error');
const { clean } = require('../utils/validation');

const router = express.Router();

const SEARCH_TYPES = ['name', 'ingredient'];
// Letters (any language), numbers, spaces and a few punctuation marks
// that appear in recipe and ingredient names, e.g. "Pad Thai", "Gruyère".
const SEARCH_PATTERN = /^[\p{L}\p{N} '’&,.-]+$/u;
const SEARCH_MAX_LENGTH = 60;
const ID_PATTERN = /^\d{1,10}$/;

router.get('/search', async (req, res) => {
  const query = clean(req.query.q);
  const type = clean(req.query.type) || 'name';

  if (!SEARCH_TYPES.includes(type)) {
    throw new HttpError(400, 'Search type must be "name" or "ingredient".');
  }
  if (!query) {
    throw new HttpError(400, 'Enter something to search for.');
  }
  if (query.length > SEARCH_MAX_LENGTH) {
    throw new HttpError(400, `Searches can be at most ${SEARCH_MAX_LENGTH} characters.`);
  }
  if (!SEARCH_PATTERN.test(query)) {
    throw new HttpError(400, 'Searches can only contain letters, numbers, spaces and - \' & , .');
  }

  const recipes =
    type === 'ingredient' ? await mealdb.filterByIngredient(query) : await mealdb.searchByName(query);

  res.json({ query, type, count: recipes.length, recipes });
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
