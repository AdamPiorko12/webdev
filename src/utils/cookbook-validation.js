/**
 * Server-side validation for personal cookbook data
 * (notes, rating, cooking status and tags).
 *
 * Each validator returns an error message (string), or null when valid.
 */

/** Cooking statuses. Keys are stored in the database, labels are shown to users. */
const STATUSES = {
  want_to_cook: 'Want to cook',
  tried: 'Tried',
  favourite: 'Favourite',
};

const LIMITS = {
  notesMax: 2000,
  tagsMax: 10,
  tagMaxLength: 30,
};

// Letters (any language), numbers, spaces and hyphens, e.g. "quick", "meal-prep".
const TAG_PATTERN = /^[\p{L}\p{N} -]+$/u;
const MEAL_ID_PATTERN = /^\d{1,10}$/;

function validateMealId(mealId) {
  if (typeof mealId !== 'string' || !MEAL_ID_PATTERN.test(mealId)) {
    return 'Recipe id must be a number.';
  }
  return null;
}

function validateNotes(notes) {
  if (typeof notes !== 'string') return 'Notes must be text.';
  if (notes.length > LIMITS.notesMax) return `Notes can be at most ${LIMITS.notesMax} characters.`;
  return null;
}

/** Rating is a whole number from 1 to 5, or null for "no rating". */
function validateRating(rating) {
  if (rating === null) return null;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return 'Rating must be a whole number from 1 to 5.';
  }
  return null;
}

function validateStatus(status) {
  if (!Object.hasOwn(STATUSES, status)) {
    return 'Status must be Want to cook, Tried or Favourite.';
  }
  return null;
}

/**
 * Accepts an array of tag strings or one comma-separated string
 * ("quick, spicy"). Returns { tags, error }: tags are trimmed, with
 * repeated spaces collapsed and duplicates removed (ignoring case).
 */
function normaliseTags(input) {
  let raw;
  if (Array.isArray(input)) raw = input;
  else if (typeof input === 'string') raw = input.split(',');
  else return { tags: [], error: 'Tags must be a list of words.' };

  const tags = [];
  const seen = new Set();
  for (const value of raw) {
    if (typeof value !== 'string') return { tags: [], error: 'Each tag must be text.' };
    const tag = value.trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    if (tag.length > LIMITS.tagMaxLength) {
      return { tags: [], error: `Each tag can be at most ${LIMITS.tagMaxLength} characters.` };
    }
    if (!TAG_PATTERN.test(tag)) {
      return { tags: [], error: 'Tags can only contain letters, numbers, spaces and hyphens.' };
    }
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(tag);
    }
  }

  if (tags.length > LIMITS.tagsMax) {
    return { tags: [], error: `You can add at most ${LIMITS.tagsMax} tags to a recipe.` };
  }
  return { tags, error: null };
}

/**
 * Reads cookbook filters from a query string (?status=tried&rating=4...).
 * Empty values mean "no filter". Returns { filters, error }.
 *   rating: "1" to "5" = at least that many stars, "none" = not rated yet
 */
function parseCookbookFilters(query, sortOptions) {
  const value = (name) => (typeof query[name] === 'string' ? query[name].trim() : '');
  const filters = {
    q: value('q'),
    status: value('status'),
    tag: value('tag'),
    category: value('category'),
    area: value('area'),
    sort: value('sort') || 'updated',
    minRating: null,
    unrated: false,
  };

  if (filters.q.length > 60) return { error: 'Search can be at most 60 characters.' };
  if (filters.status && validateStatus(filters.status)) return { error: validateStatus(filters.status) };
  if (!sortOptions.includes(filters.sort)) return { error: 'Unknown sort option.' };

  for (const name of ['tag', 'category', 'area']) {
    if (filters[name].length > 50 || (filters[name] && !/^[\p{L}\p{N} '’&,.-]+$/u.test(filters[name]))) {
      return { error: `Invalid ${name} filter.` };
    }
  }

  const rating = value('rating');
  if (rating === 'none') filters.unrated = true;
  else if (/^[1-5]$/.test(rating)) filters.minRating = Number(rating);
  else if (rating) return { error: 'Rating filter must be 1 to 5 or "none".' };

  return { filters, error: null };
}

module.exports = {
  STATUSES,
  parseCookbookFilters,
  LIMITS,
  validateMealId,
  validateNotes,
  validateRating,
  validateStatus,
  normaliseTags,
};
