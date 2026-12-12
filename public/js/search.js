/**
 * Home page recipe search and filters (public, no login needed).
 *
 * Any combination works: a recipe name OR up to 3 ingredients, plus a
 * category and/or a cuisine, plus a sort order. The whole search lives in
 * the URL (/?q=pasta&type=name&cuisine=Italian&sort=name-asc), so results
 * can be bookmarked or shared, and Back/Forward move between searches.
 */

const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchHint = document.getElementById('search-hint');
const categorySelect = document.getElementById('category-select');
const cuisineSelect = document.getElementById('cuisine-select');
const resultsSection = document.getElementById('results');
const resultsHeading = document.getElementById('results-heading');
const resultsStatus = document.getElementById('results-status');
const resultsList = document.getElementById('results-list');
const sortField = document.getElementById('sort-field');
const sortSelect = document.getElementById('sort-select');
const activeFilters = document.getElementById('active-filters');
const searchNotices = document.getElementById('search-notices');
const randomButton = document.getElementById('random-button');

const SEARCH_TYPES = {
  name: {
    placeholder: 'e.g. lasagne',
    hint: 'Search by recipe name, e.g. lasagne, curry or pie.',
  },
  ingredient: {
    placeholder: 'e.g. chicken, garlic',
    hint: 'Up to 3 ingredients separated by commas. Recipes must use all of them.',
  },
};
const SORT_VALUES = ['relevance', 'name-asc', 'name-desc'];
const DEFAULT_SEARCH = { query: '', type: 'name', category: '', cuisine: '', sort: 'relevance' };

// Each search gets a number. If an older, slower search finishes after a
// newer one, its results are ignored instead of overwriting the new ones.
let latestSearchId = 0;

// Filter menus are filled from the API; until then a value from the URL
// is kept here so it can be selected once the options arrive.
const optionsReady = loadFilterOptions();

// ---------- Reading and writing the search ----------

function getSelectedType() {
  const checked = searchForm.querySelector('input[name="type"]:checked');
  return checked && SEARCH_TYPES[checked.value] ? checked.value : 'name';
}

function updateTypeHelp() {
  const { placeholder, hint } = SEARCH_TYPES[getSelectedType()];
  searchInput.placeholder = placeholder;
  searchHint.textContent = hint;
}

/** The search currently shown in the form. */
function readSearchFromForm() {
  return {
    query: searchInput.value.trim(),
    type: getSelectedType(),
    category: categorySelect.value,
    cuisine: cuisineSelect.value,
    sort: sortSelect.value,
  };
}

/** Puts a search into the form controls. */
function fillForm(search) {
  searchInput.value = search.query;
  const radio = searchForm.querySelector(`input[name="type"][value="${search.type}"]`);
  if (radio) radio.checked = true;
  categorySelect.value = search.category;
  cuisineSelect.value = search.cuisine;
  sortSelect.value = search.sort;
  updateTypeHelp();
}

function readSearchFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type');
  const sort = params.get('sort');
  return {
    query: (params.get('q') || '').trim(),
    type: SEARCH_TYPES[type] ? type : 'name',
    category: params.get('category') || '',
    cuisine: params.get('cuisine') || '',
    sort: SORT_VALUES.includes(sort) ? sort : 'relevance',
  };
}

/** Builds the query string, leaving out empty and default values. */
function toQueryString(search) {
  const params = new URLSearchParams();
  if (search.query) params.set('q', search.query);
  if (search.query && search.type !== 'name') params.set('type', search.type);
  if (search.category) params.set('category', search.category);
  if (search.cuisine) params.set('cuisine', search.cuisine);
  if (search.sort !== 'relevance') params.set('sort', search.sort);
  return params.toString();
}

function writeSearchToUrl(search) {
  const query = toQueryString(search);
  const url = query ? `/?${query}` : '/';
  if (url !== window.location.pathname + window.location.search) {
    window.history.pushState(null, '', url);
  }
}

function hasSearch(search) {
  return Boolean(search.query || search.category || search.cuisine);
}

// ---------- Filter menus ----------

function addOptions(select, values) {
  values.forEach((value) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
}

/** Loads category and cuisine names into the two menus. */
async function loadFilterOptions() {
  try {
    const { categories, cuisines } = await fetchJson('/api/recipes/options');
    addOptions(categorySelect, categories);
    addOptions(cuisineSelect, cuisines);
  } catch {
    // Search by name or ingredient still works without the menus.
    [categorySelect, cuisineSelect].forEach((select) => {
      select.disabled = true;
      select.options[0].textContent = 'Filters unavailable';
    });
  }
}

/**
 * A select can only show values it has an option for. If the URL has a
 * value that is not in the list (yet), add it so the search is not lost;
 * the server will say if it is not valid.
 */
function ensureOption(select, value) {
  if (value && ![...select.options].some((option) => option.value === value)) {
    addOptions(select, [value]);
  }
}

// ---------- Results ----------

/** Heading like: Recipes with "chicken, garlic" */
function headingFor(search) {
  if (search.query && search.type === 'ingredient') return `Recipes with "${search.query}"`;
  if (search.query) return `Results for "${search.query}"`;
  const parts = [search.cuisine, search.category].filter(Boolean);
  return `${parts.join(' ')} recipes`;
}

/** Removable chips showing each active filter, e.g. [Seafood ×]. */
function renderActiveFilters(search) {
  const chips = [];
  const addChip = (label, clear) => {
    const button = el('button', '', 'filter-chip');
    button.type = 'button';
    button.append(el('span', label), el('span', '×', 'filter-chip-x'));
    button.setAttribute('aria-label', `Remove filter: ${label}`);
    button.addEventListener('click', () => {
      const next = { ...search, ...clear };
      if (hasSearch(next)) startSearch(next, { moveFocus: true });
      else clearSearch();
    });
    const item = el('li');
    item.append(button);
    chips.push(item);
  };

  if (search.query) {
    addChip(search.type === 'ingredient' ? `Ingredients: ${search.query}` : `Name: ${search.query}`, { query: '' });
  }
  if (search.category) addChip(`Category: ${search.category}`, { category: '' });
  if (search.cuisine) addChip(`Cuisine: ${search.cuisine}`, { cuisine: '' });

  if (chips.length > 1) {
    const clearAll = el('button', 'Clear all', 'filter-chip filter-chip--clear');
    clearAll.type = 'button';
    clearAll.addEventListener('click', clearSearch);
    const item = el('li');
    item.append(clearAll);
    chips.push(item);
  }

  activeFilters.replaceChildren(...chips);
  activeFilters.hidden = chips.length === 0;
}

function renderNotices(notices = []) {
  searchNotices.replaceChildren(...notices.map((notice) => el('li', notice)));
  searchNotices.hidden = notices.length === 0;
}

/** Suggestions when nothing matches, depending on what was searched. */
function emptyResultsState(search) {
  const actions = [];
  const filterCount = [search.query, search.category, search.cuisine].filter(Boolean).length;

  if (filterCount > 1) {
    return {
      type: 'empty',
      title: 'No recipes match all of these filters.',
      message: 'Remove one of the filters above to see more recipes.',
      actions: [{ label: 'Clear all filters', onClick: clearSearch }],
    };
  }

  let message = 'Try something else.';
  if (search.query && search.type === 'name') {
    message = 'Try a shorter or different word, or look for it as an ingredient.';
    actions.push({
      label: 'Search as an ingredient',
      onClick: () => startSearch({ ...search, type: 'ingredient' }, { moveFocus: true }),
    });
  } else if (search.query) {
    message = 'Ingredient search matches whole ingredient names, like "chicken" or "garlic". Try another ingredient, or search recipe names instead.';
    actions.push({
      label: 'Search recipe names',
      onClick: () => startSearch({ ...search, type: 'name' }, { moveFocus: true }),
    });
  } else if (search.cuisine) {
    message = "TheMealDB lists every country's cuisine, but some have no recipes yet. Try another cuisine.";
  }

  return { type: 'empty', title: 'No recipes found.', message, actions };
}

async function runSearch(search, { moveFocus = false } = {}) {
  const searchId = ++latestSearchId;
  const heading = headingFor(search);

  resultsSection.hidden = false;
  resultsHeading.textContent = heading;
  document.title = `${heading} | RecipeShelf`;
  renderActiveFilters(search);
  renderNotices();
  sortField.hidden = true;
  resultsList.replaceChildren();
  resultsList.setAttribute('aria-busy', 'true');
  showState(resultsStatus, { type: 'loading', title: 'Searching recipes…' });
  if (moveFocus) resultsHeading.focus();

  try {
    const params = new URLSearchParams({ type: search.type, sort: search.sort });
    if (search.query) params.set('q', search.query);
    if (search.category) params.set('category', search.category);
    if (search.cuisine) params.set('cuisine', search.cuisine);

    const data = await fetchJson(`/api/recipes/search?${params}`);
    if (searchId !== latestSearchId) return; // a newer search has started

    renderNotices(data.notices);
    if (data.recipes.length === 0) {
      showState(resultsStatus, emptyResultsState(search));
      return;
    }

    const noun = data.count === 1 ? 'recipe' : 'recipes';
    showState(resultsStatus, { type: 'info', title: `${data.count} ${noun} found` });
    sortField.hidden = data.count < 2; // nothing to sort with one result
    resultsList.append(...data.recipes.map(createRecipeCard));
  } catch (err) {
    if (searchId !== latestSearchId) return;
    showState(resultsStatus, {
      type: 'error',
      title: 'Sorry, the search did not work.',
      message: err.message,
      actions: [{ label: 'Try again', onClick: () => runSearch(search) }],
    });
  } finally {
    if (searchId === latestSearchId) resultsList.removeAttribute('aria-busy');
  }
}

/** Shows a search in the form and URL, then runs it. */
function startSearch(search, options) {
  ensureOption(categorySelect, search.category);
  ensureOption(cuisineSelect, search.cuisine);
  fillForm(search);
  writeSearchToUrl(search);
  runSearch(search, options);
}

function clearSearch() {
  fillForm(DEFAULT_SEARCH);
  writeSearchToUrl(DEFAULT_SEARCH);
  showResultsFor(DEFAULT_SEARCH);
  searchInput.focus();
}

/** Runs the search if there is one, otherwise hides the results. */
function showResultsFor(search) {
  if (hasSearch(search)) {
    runSearch(search);
    return;
  }
  latestSearchId += 1; // ignore any search still in progress
  resultsSection.hidden = true;
  resultsList.replaceChildren();
  clearState(resultsStatus);
  document.title = 'RecipeShelf | Discover recipes, build your cookbook';
}

// ---------- Events ----------

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const search = readSearchFromForm();
  if (!hasSearch(search)) {
    searchInput.focus();
    resultsSection.hidden = false;
    resultsHeading.textContent = 'Search recipes';
    activeFilters.hidden = true;
    renderNotices();
    sortField.hidden = true;
    resultsList.replaceChildren();
    showState(resultsStatus, {
      type: 'info',
      title: 'Type a recipe name or ingredients, or choose a category or cuisine.',
    });
    return;
  }
  startSearch(search, { moveFocus: true });
});

searchForm.addEventListener('change', (event) => {
  if (event.target.name === 'type') {
    updateTypeHelp();
    return;
  }
  // Choosing a category or cuisine applies it straight away.
  if (event.target === categorySelect || event.target === cuisineSelect) {
    const search = readSearchFromForm();
    if (hasSearch(search)) startSearch(search);
    else clearSearch();
  }
});

sortSelect.addEventListener('change', () => {
  startSearch(readSearchFromForm());
});

// "Try:" links run the search on this page instead of reloading it.
document.querySelectorAll('.chip-list a.chip').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const params = new URL(link.href).searchParams;
    startSearch(
      {
        ...DEFAULT_SEARCH,
        query: params.get('q') || '',
        type: params.get('type') || 'name',
        category: params.get('category') || '',
        cuisine: params.get('cuisine') || '',
      },
      { moveFocus: true }
    );
  });
});

randomButton.addEventListener('click', async () => {
  randomButton.disabled = true;
  randomButton.textContent = 'Finding a recipe…';
  try {
    const { recipe } = await fetchJson('/api/recipes/random');
    window.location.assign(`/recipe?id=${encodeURIComponent(recipe.id)}`);
  } catch (err) {
    randomButton.disabled = false;
    randomButton.textContent = 'Surprise me';
    resultsSection.hidden = false;
    resultsHeading.textContent = 'Surprise me';
    activeFilters.hidden = true;
    sortField.hidden = true;
    resultsList.replaceChildren();
    showState(resultsStatus, { type: 'error', title: 'Could not find a random recipe.', message: err.message });
  }
});

// Back and Forward buttons: show the search that matches the new URL.
window.addEventListener('popstate', () => {
  const search = readSearchFromUrl();
  ensureOption(categorySelect, search.category);
  ensureOption(cuisineSelect, search.cuisine);
  fillForm(search);
  showResultsFor(search);
});

// The browser can restore this page from its cache when going Back; make
// sure the Surprise me button is usable again.
window.addEventListener('pageshow', () => {
  randomButton.disabled = false;
  randomButton.textContent = 'Surprise me';
});

// On page load, run the search from the URL if there is one. The filter
// menus are filled first so the chosen values show as selected.
(async function init() {
  const search = readSearchFromUrl();
  fillForm({ ...search, category: '', cuisine: '' });
  if (hasSearch(search)) {
    resultsSection.hidden = false;
    showState(resultsStatus, { type: 'loading', title: 'Searching recipes…' });
  }
  await optionsReady;
  ensureOption(categorySelect, search.category);
  ensureOption(cuisineSelect, search.cuisine);
  fillForm(search);
  showResultsFor(search);
})();
