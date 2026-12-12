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
  const [meals, cuisineNames] = await Promise.all([
    request('lookup.php', { i: id }).then(mealsFrom),
    getCuisineNameLookup(),
  ]);
  return meals[0] ? withCuisineName(toDetail(meals[0]), cuisineNames) : null;
}

/** A random full recipe (random.php). Never cached, or it would stop being random. */
async function getRandomRecipe() {
  const [meal] = mealsFrom(await request('random.php', {}, { useCache: false }));
  return meal ? toDetail(meal) : null;
}

// ---------- Categories, cuisines and advanced search (Stage 5) ----------

/** All category names, e.g. ["Beef", "Breakfast", ...] (list.php?c=list). */
async function listCategories() {
  const meals = mealsFrom(await request('list.php', { c: 'list' }));
  return meals
    .map((meal) => text(meal.strCategory))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * All cuisines (list.php?a=list), e.g. { name: "Italian", country: "Italy" }.
 * TheMealDB lists every country, including some with no recipes yet.
 */
async function listCuisines() {
  const meals = mealsFrom(await request('list.php', { a: 'list' }));
  return meals
    .map((meal) => ({ name: text(meal.strArea) || text(meal.strCountry), country: text(meal.strCountry) }))
    .filter((cuisine) => cuisine.name)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Map from country to cuisine name ("Brazil" -> "Brazilian"), used to show
 * consistent cuisine names. If the list cannot be loaded, names are shown
 * as TheMealDB sent them instead of failing the whole request.
 */
async function getCuisineNameLookup() {
  try {
    const cuisines = await listCuisines();
    return new Map(cuisines.filter((c) => c.country).map((c) => [c.country.toLowerCase(), c.name]));
  } catch {
    return new Map();
  }
}

function withCuisineName(recipe, cuisineNames) {
  const name = recipe.area && cuisineNames.get(recipe.area.toLowerCase());
  return name ? { ...recipe, area: name } : recipe;
}

/** Recipes in one category (filter.php?c=). */
async function filterByCategory(category) {
  const meals = mealsFrom(await request('filter.php', { c: category }));
  return meals.map(toSummary);
}

/**
 * Recipes from one cuisine. TheMealDB files older recipes under the
 * cuisine name ("Italian") but newer ones only under the country
 * ("Brazil"), so both are requested and the two lists are combined.
 */
async function filterByCuisine({ name, country }) {
  const requests = [request('filter.php', { a: name })];
  if (country && country.toLowerCase() !== name.toLowerCase()) {
    requests.push(request('filter.php', { a: country }));
  }
  const lists = (await Promise.all(requests)).map((data) => mealsFrom(data).map(toSummary));

  const byId = new Map();
  lists.flat().forEach((recipe) => {
    if (!byId.has(recipe.id)) byId.set(recipe.id, recipe);
  });
  return [...byId.values()];
}

/**
 * Keeps only recipes that appear in every list (the "AND" of all filters).
 * Details missing from one list (e.g. category) are filled in from another.
 */
function intersectLists(lists) {
  const [first, ...others] = lists;
  const otherMaps = others.map((list) => new Map(list.map((recipe) => [recipe.id, recipe])));

  return first
    .filter((recipe) => otherMaps.every((map) => map.has(recipe.id)))
    .map((recipe) => {
      const merged = { ...recipe };
      for (const map of otherMaps) {
        const other = map.get(recipe.id);
        for (const field of ['name', 'thumb', 'category', 'area']) {
          if (!merged[field] && other[field]) merged[field] = other[field];
        }
      }
      return merged;
    });
}

const SORTERS = {
  relevance: null, // keep TheMealDB's order
  'name-asc': (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  'name-desc': (a, b) => b.name.localeCompare(a.name, 'en', { sensitivity: 'base' }),
};

// The free API may cap how many recipes one filter returns.
const POSSIBLE_RESULT_CAP = 100;

/**
 * Combines any of: a name search OR 1 to 3 ingredients, a category and a
 * cuisine. The free API only filters by one thing per request, so each
 * filter is a separate request (cached), and only recipes that appear in
 * every result are kept.
 *
 *   options: { query, type: 'name' | 'ingredient', ingredients: [],
 *              category, cuisine: { name, country }, sort }
 *   returns: { recipes, notices } where notices explain anything the
 *            user should know about how the results were found.
 */
async function advancedSearch({ query, type, ingredients = [], category, cuisine, sort = 'relevance' }) {
  const sources = [];
  const notices = [];

  if (query && type === 'name') sources.push(searchByName(query));
  if (type === 'ingredient') ingredients.forEach((ingredient) => sources.push(filterByIngredient(ingredient)));
  if (category) sources.push(filterByCategory(category));
  if (cuisine) sources.push(filterByCuisine(cuisine));

  const [lists, cuisineNames] = await Promise.all([Promise.all(sources), getCuisineNameLookup()]);

  if (ingredients.length > 1) {
    notices.push(`Showing recipes that use all of: ${ingredients.join(', ')}.`);
  }
  if (lists.some((list) => list.length >= POSSIBLE_RESULT_CAP)) {
    notices.push(
      "TheMealDB's free API may limit how many recipes one filter returns, so a few matches could be missing. Add another filter to narrow the search."
    );
  }

  const recipes = intersectLists(lists).map((recipe) => {
    const result = withCuisineName(recipe, cuisineNames);
    // When a filter is active we know the value for every result.
    if (category) result.category = category;
    if (cuisine) result.area = cuisine.name;
    return result;
  });

  if (SORTERS[sort]) recipes.sort(SORTERS[sort]);
  return { recipes, notices };
}

module.exports = {
  SORT_OPTIONS: Object.keys(SORTERS),
  searchByName,
  filterByIngredient,
  getRecipeById,
  getRandomRecipe,
  listCategories,
  listCuisines,
  advancedSearch,
};
