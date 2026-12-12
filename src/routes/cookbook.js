/**
 * Personal cookbook API: /api/cookbook (every route requires login)
 *
 *   GET    /                  list my saved recipes; optional filters:
 *                             ?q= &status= &rating=1..5|none &tag= &category= &area= &sort=
 *   GET    /facets            values to filter by (statuses, categories, cuisines, tags) with counts
 *   GET    /tags              my tags, with how many recipes use each
 *   GET    /meal/:mealId      is this TheMealDB recipe in my cookbook?
 *   POST   /                  save a recipe   { mealId, status? }
 *   GET    /:id               one saved recipe
 *   PATCH  /:id               edit any of { notes, rating, status, tags }
 *   DELETE /:id               remove from my cookbook
 *
 * The user id always comes from the session (req.user.id). A saved
 * recipe that belongs to someone else answers 404, exactly like one that
 * does not exist, so ids cannot be used to discover other users' data.
 */
const express = require('express');
const cookbook = require('../models/cookbook-model');
const mealdb = require('../services/mealdb');
const HttpError = require('../utils/http-error');
const { requireAuth } = require('../middleware/auth');
const {
  validateMealId,
  validateNotes,
  validateRating,
  validateStatus,
  normaliseTags,
  parseCookbookFilters,
} = require('../utils/cookbook-validation');

const router = express.Router();
router.use(requireAuth);

const ID_PATTERN = /^\d{1,10}$/;

/** Reads :id from the URL and loads that saved recipe, or throws 404. */
function loadOwnRecipe(req) {
  if (!ID_PATTERN.test(req.params.id)) throw new HttpError(404, 'Saved recipe not found.');
  const recipe = cookbook.findById(Number(req.params.id), req.user.id);
  if (!recipe) throw new HttpError(404, 'Saved recipe not found.');
  return recipe;
}

router.get('/', (req, res) => {
  const { filters, error } = parseCookbookFilters(req.query, cookbook.SORT_OPTIONS);
  if (error) throw new HttpError(400, error);

  const recipes = cookbook.listByUser(req.user.id, filters);
  res.json({ count: recipes.length, total: cookbook.countByUser(req.user.id), recipes });
});

router.get('/facets', (req, res) => {
  res.json(cookbook.facets(req.user.id));
});

router.get('/tags', (req, res) => {
  res.json({ tags: cookbook.tagCounts(req.user.id) });
});

router.get('/meal/:mealId', (req, res) => {
  if (validateMealId(req.params.mealId)) throw new HttpError(400, 'Recipe id must be a number.');
  res.json({ savedRecipe: cookbook.findByMealId(req.params.mealId, req.user.id) });
});

router.post('/', async (req, res) => {
  const body = req.body || {};
  const mealId = typeof body.mealId === 'string' ? body.mealId.trim() : String(body.mealId ?? '');
  const status = body.status === undefined ? 'want_to_cook' : body.status;

  const problem = validateMealId(mealId) || validateStatus(status);
  if (problem) throw new HttpError(400, problem);

  const existing = cookbook.findByMealId(mealId, req.user.id);
  if (existing) {
    return res.status(409).json({ error: 'This recipe is already in your cookbook.', savedRecipe: existing });
  }

  // Only the id comes from the browser. The name, photo, category and
  // cuisine are looked up from TheMealDB, so they cannot be faked.
  const recipe = await mealdb.getRecipeById(mealId);
  if (!recipe) throw new HttpError(404, 'Recipe not found.');

  try {
    const savedRecipe = cookbook.create(req.user.id, recipe, status);
    res.status(201).json({ message: 'Saved to your cookbook.', savedRecipe });
  } catch (err) {
    // Two clicks at once: the UNIQUE (user_id, meal_id) rule stops a duplicate.
    if (/UNIQUE constraint failed/i.test(err.message)) {
      return res.status(409).json({
        error: 'This recipe is already in your cookbook.',
        savedRecipe: cookbook.findByMealId(mealId, req.user.id),
      });
    }
    throw err;
  }
});

router.get('/:id', (req, res) => {
  res.json({ savedRecipe: loadOwnRecipe(req) });
});

router.patch('/:id', (req, res) => {
  const current = loadOwnRecipe(req);
  const body = req.body || {};

  // Fields that are left out keep their current value.
  const changes = {
    notes: body.notes === undefined ? current.notes : body.notes,
    rating: body.rating === undefined ? current.rating : body.rating,
    status: body.status === undefined ? current.status : body.status,
    tags: undefined,
  };
  // Forms send an empty rating as "" and numbers as text: convert them.
  if (changes.rating === '') changes.rating = null;
  if (typeof changes.rating === 'string' && /^\d$/.test(changes.rating)) {
    changes.rating = Number(changes.rating);
  }
  if (typeof changes.notes === 'string') changes.notes = changes.notes.trim();

  const fields = {};
  const notesError = validateNotes(changes.notes);
  const ratingError = validateRating(changes.rating);
  const statusError = validateStatus(changes.status);
  if (notesError) fields.notes = notesError;
  if (ratingError) fields.rating = ratingError;
  if (statusError) fields.status = statusError;

  if (body.tags !== undefined) {
    const { tags, error } = normaliseTags(body.tags);
    if (error) fields.tags = error;
    changes.tags = tags;
  }

  if (Object.keys(fields).length > 0) {
    return res.status(400).json({ error: 'Please fix the highlighted fields.', fields });
  }

  const savedRecipe = cookbook.update(current.id, req.user.id, changes);
  res.json({ message: 'Changes saved.', savedRecipe });
});

router.delete('/:id', (req, res) => {
  const current = loadOwnRecipe(req);
  cookbook.remove(current.id, req.user.id);
  res.json({ message: `"${current.name}" was removed from your cookbook.` });
});

module.exports = router;
