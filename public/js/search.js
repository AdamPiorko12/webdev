/**
 * Home page recipe search (public, no login needed).
 *
 * The search is stored in the URL (/?q=pasta&type=name), so results can
 * be bookmarked or shared, and the browser's Back button returns to them.
 */

const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchHint = document.getElementById('search-hint');
const resultsSection = document.getElementById('results');
const resultsHeading = document.getElementById('results-heading');
const resultsStatus = document.getElementById('results-status');
const resultsList = document.getElementById('results-list');
const randomButton = document.getElementById('random-button');

const SEARCH_TYPES = {
  name: {
    placeholder: 'e.g. lasagne',
    hint: 'Search by recipe name, e.g. lasagne, curry or pie.',
  },
  ingredient: {
    placeholder: 'e.g. garlic',
    hint: 'Search by one ingredient, e.g. chicken, salmon or garlic.',
  },
};

// Each search gets a number. If an older, slower search finishes after a
// newer one, its results are ignored instead of overwriting the new ones.
let latestSearchId = 0;

function getSelectedType() {
  const checked = searchForm.querySelector('input[name="type"]:checked');
  return checked && SEARCH_TYPES[checked.value] ? checked.value : 'name';
}

function setSelectedType(type) {
  const radio = searchForm.querySelector(`input[name="type"][value="${type}"]`);
  if (radio) radio.checked = true;
  updateTypeHelp();
}

function updateTypeHelp() {
  const { placeholder, hint } = SEARCH_TYPES[getSelectedType()];
  searchInput.placeholder = placeholder;
  searchHint.textContent = hint;
}

/** Reads ?q=...&type=... from the address bar. */
function readSearchFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const type = SEARCH_TYPES[params.get('type')] ? params.get('type') : 'name';
  return { query: (params.get('q') || '').trim(), type };
}

/** Saves the search in the address bar and browser history. */
function writeSearchToUrl(query, type) {
  const url = `/?${new URLSearchParams({ q: query, type })}`;
  if (url !== window.location.pathname + window.location.search) {
    window.history.pushState({ query, type }, '', url);
  }
}

function resetResults() {
  latestSearchId += 1; // ignore any search still in progress
  resultsSection.hidden = true;
  resultsList.replaceChildren();
  clearState(resultsStatus);
  document.title = 'RecipeShelf | Discover recipes, build your cookbook';
}

/** Suggestions shown when nothing matches, e.g. "Search by ingredient instead". */
function emptyResultsState(query, type) {
  const otherType = type === 'name' ? 'ingredient' : 'name';
  const message =
    type === 'name'
      ? 'Try a shorter or different word, or look for it as an ingredient.'
      : 'Ingredient search matches whole ingredient names, like "chicken" or "garlic". Try another ingredient, or search recipe names instead.';

  return {
    type: 'empty',
    title: `No recipes found for "${query}".`,
    message,
    actions: [
      {
        label: otherType === 'ingredient' ? 'Search as an ingredient' : 'Search recipe names',
        onClick: () => startSearch(query, otherType, { moveFocus: true }),
      },
    ],
  };
}

async function runSearch(query, type, { moveFocus = false } = {}) {
  const searchId = ++latestSearchId;
  const label = type === 'ingredient' ? `Recipes with "${query}"` : `Results for "${query}"`;

  resultsSection.hidden = false;
  resultsHeading.textContent = label;
  resultsList.replaceChildren();
  resultsList.setAttribute('aria-busy', 'true');
  showState(resultsStatus, { type: 'loading', title: 'Searching recipes…' });
  document.title = `${label} | RecipeShelf`;
  if (moveFocus) resultsHeading.focus();

  try {
    const params = new URLSearchParams({ q: query, type });
    const data = await fetchJson(`/api/recipes/search?${params}`);
    if (searchId !== latestSearchId) return; // a newer search has started

    if (data.recipes.length === 0) {
      showState(resultsStatus, emptyResultsState(query, type));
      return;
    }

    const noun = data.count === 1 ? 'recipe' : 'recipes';
    showState(resultsStatus, { type: 'info', title: `${data.count} ${noun} found` });
    resultsList.append(...data.recipes.map(createRecipeCard));
  } catch (err) {
    if (searchId !== latestSearchId) return;
    showState(resultsStatus, {
      type: 'error',
      title: 'Sorry, the search did not work.',
      message: err.message,
      actions: [{ label: 'Try again', onClick: () => runSearch(query, type) }],
    });
  } finally {
    if (searchId === latestSearchId) resultsList.removeAttribute('aria-busy');
  }
}

/** Puts the search into the form and URL, then runs it. */
function startSearch(query, type, options) {
  searchInput.value = query;
  setSelectedType(type);
  writeSearchToUrl(query, type);
  runSearch(query, type, options);
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const query = searchInput.value.trim();
  if (!query) {
    searchInput.focus();
    resultsSection.hidden = false;
    resultsHeading.textContent = 'Search recipes';
    resultsList.replaceChildren();
    showState(resultsStatus, { type: 'info', title: 'Type a recipe name or an ingredient to search.' });
    return;
  }
  startSearch(query, getSelectedType(), { moveFocus: true });
});

searchForm.addEventListener('change', (event) => {
  if (event.target.name === 'type') updateTypeHelp();
});

// "Try:" links run the search on this page instead of reloading it.
document.querySelectorAll('.chip-list a.chip').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const params = new URL(link.href).searchParams;
    startSearch(params.get('q'), params.get('type'), { moveFocus: true });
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
    resultsList.replaceChildren();
    showState(resultsStatus, { type: 'error', title: 'Could not find a random recipe.', message: err.message });
  }
});

// Back and Forward buttons: show the search that matches the new URL.
window.addEventListener('popstate', () => {
  const { query, type } = readSearchFromUrl();
  searchInput.value = query;
  setSelectedType(type);
  if (query) runSearch(query, type);
  else resetResults();
});

// The browser can restore this page from its cache when going Back; make
// sure the Surprise me button is usable again.
window.addEventListener('pageshow', () => {
  randomButton.disabled = false;
  randomButton.textContent = 'Surprise me';
});

// On page load, run the search from the URL if there is one.
(function init() {
  const { query, type } = readSearchFromUrl();
  setSelectedType(type);
  if (query) {
    searchInput.value = query;
    runSearch(query, type);
  }
})();
