/**
 * TheMealDB client. This is the only file that talks to the external API.
 * Docs: https://www.themealdb.com/api.php
 *
 * The browser never calls TheMealDB directly: it calls our /api/recipes
 * routes, which call these functions. That lets us validate input, hide
 * the API key, cache responses and turn API failures into clear messages.
 *
 * Every function returns our own simplified recipe objects (see
 * toSummary and toDetail), so the frontend never depends on TheMealDB's
 * field names such as strMeal or strIngredient7.
 */
const config = require('../config');
const HttpError = require('../utils/http-error');

// ---------- Small in-memory cache ----------
// Stores recent API responses for a few minutes, so repeating a search is
// instant and we send fewer requests to TheMealDB. This is a cache of
// public API data only; nothing belonging to users is kept here.
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 300;
const cache = new Map();

function readCache(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expires < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.data;
}

function writeCache(key, data) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    // Maps remember insertion order, so the first key is the oldest.
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { data, expires: Date.now() + CACHE_TTL_MS });
}

// ---------- Low-level request ----------

const SERVICE_DOWN = 'The recipe service is not responding right now. Please try again shortly.';

/**
 * Calls an endpoint such as 'search.php' with query parameters and returns
 * the parsed JSON. Throws HttpError 504 on timeout and 502 on any other
 * failure (network error, bad status, response that is not JSON).
 */
async function request(endpoint, params = {}, { useCache = true } = {}) {
  const url = new URL(`${config.mealdb.baseUrl}/${config.mealdb.apiKey}/${endpoint}`);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  const cacheKey = url.toString();
  if (useCache) {
    const cached = readCache(cacheKey);
    if (cached !== undefined) return cached;
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(config.mealdb.timeoutMs),
    });
  } catch (err) {
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    console.error(`TheMealDB request failed (${endpoint}):`, err.message);
    throw new HttpError(timedOut ? 504 : 502, SERVICE_DOWN);
  }

  if (!response.ok) {
    console.error(`TheMealDB responded ${response.status} for ${endpoint}`);
    throw new HttpError(502, SERVICE_DOWN);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    console.error(`TheMealDB sent a response that is not JSON for ${endpoint}`);
    throw new HttpError(502, SERVICE_DOWN);
  }

  if (useCache) writeCache(cacheKey, data);
  return data;
}

/** TheMealDB answers "no results" with { meals: null }. Always return an array. */
function mealsFrom(data) {
  return data && Array.isArray(data.meals) ? data.meals : [];
}

// ---------- Converting API data into our own shape ----------

/** Keeps only http(s) links, so a bad value can never become a javascript: URL. */
function safeUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Short version used for result cards. */
function toSummary(meal) {
  return {
    id: text(meal.idMeal),
    name: text(meal.strMeal),
    thumb: safeUrl(meal.strMealThumb),
    category: text(meal.strCategory),
    // Newer API responses may leave strArea empty and fill strCountry instead.
    area: text(meal.strArea) || text(meal.strCountry),
  };
}

/** Collects strIngredient1..20 + strMeasure1..20 into one list, skipping empty slots. */
function ingredientsOf(meal) {
  const ingredients = [];
  for (let i = 1; i <= 20; i += 1) {
    const name = text(meal[`strIngredient${i}`]);
    if (name) {
      ingredients.push({ name, measure: text(meal[`strMeasure${i}`]) });
    }
  }
  return ingredients;
}

/**
 * Splits the instructions into steps. Lines that only say "Step 1" (or
 * similar) are dropped, because the page numbers the steps itself.
 */
function stepsOf(instructions) {
  return text(instructions)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^step\s*\d+[.:]?$/i.test(line));
}

/** Full version used on the recipe page. */
function toDetail(meal) {
  return {
    ...toSummary(meal),
    tags: text(meal.strTags)
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    ingredients: ingredientsOf(meal),
    steps: stepsOf(meal.strInstructions),
    youtube: safeUrl(meal.strYoutube),
    source: safeUrl(meal.strSource),
  };
}

// ---------- Public functions used by the routes ----------

/** Recipes whose name contains `name` (TheMealDB search.php?s=). */
async function searchByName(name) {
  const meals = mealsFrom(await request('search.php', { s: name }));
  return meals.map(toSummary);
}

/**
 * Recipes that use an ingredient (filter.php?i=). TheMealDB matches whole
 * ingredient names and expects underscores instead of spaces,
 * e.g. "chicken breast" -> "chicken_breast". The free API accepts one
 * ingredient per request.
 */
async function filterByIngredient(ingredient) {
  const apiValue = ingredient.trim().toLowerCase().replace(/\s+/g, '_');
  const meals = mealsFrom(await request('filter.php', { i: apiValue }));
  return meals.map(toSummary);
}

/** One full recipe by id (lookup.php?i=), or null when it does not exist. */
async function getRecipeById(id) {
  const [meal] = mealsFrom(await request('lookup.php', { i: id }));
  return meal ? toDetail(meal) : null;
}

/** A random full recipe (random.php). Never cached, or it would stop being random. */
async function getRandomRecipe() {
  const [meal] = mealsFrom(await request('random.php', {}, { useCache: false }));
  return meal ? toDetail(meal) : null;
}

module.exports = {
  searchByName,
  filterByIngredient,
  getRecipeById,
  getRandomRecipe,
};
