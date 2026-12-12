/**
 * My cookbook page (private/cookbook.html): lists the recipes this user
 * has saved, with search, filters and sorting. Data comes from our own
 * database via /api/cookbook, so the page still works when TheMealDB is
 * unavailable.
 *
 * The filters live in the URL (/cookbook?status=tried&rating=4), so the
 * view survives a refresh and the Back button.
 */

const cookbookStatus = document.getElementById('cookbook-status');
const cookbookList = document.getElementById('cookbook-list');
const cookbookSummary = document.getElementById('cookbook-summary');
const filterForm = document.getElementById('cookbook-filters');
const countText = document.getElementById('cookbook-count');
const clearButton = document.getElementById('cb-clear');
const moreFilters = document.getElementById('more-filters');
const moreFiltersCount = document.getElementById('more-filters-count');

const FILTER_NAMES = ['q', 'status', 'rating', 'tag', 'category', 'area', 'sort'];
const MORE_FILTER_NAMES = ['rating', 'tag', 'category', 'area']; // inside "More filters"
const DEFAULT_SORT = 'updated';

let latestLoadId = 0;
let searchTimer = null;

// ---------- Filter values ----------

/** Current filter values from the form, e.g. { q: '', status: 'tried', ... } */
function readFilters() {
  const values = {};
  FILTER_NAMES.forEach((name) => {
    const field = filterForm.elements[name];
    values[name] = (field.value || '').trim();
  });
  return values;
}

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const values = {};
  FILTER_NAMES.forEach((name) => {
    values[name] = (params.get(name) || '').trim();
  });
  values.sort = values.sort || DEFAULT_SORT;
  return values;
}

/** Leaves out empty values and the default sort, to keep URLs short. */
function toQueryString(filters) {
  const params = new URLSearchParams();
  FILTER_NAMES.forEach((name) => {
    const value = filters[name];
    if (value && !(name === 'sort' && value === DEFAULT_SORT)) params.set(name, value);
  });
  return params.toString();
}

function isFiltered(filters) {
  return FILTER_NAMES.some((name) => name !== 'sort' && filters[name]);
}

/** Adds an option to a select if it is missing (e.g. a tag from an old link). */
function ensureOption(select, value, label = value) {
  if (value && ![...select.options].some((option) => option.value === value)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.append(option);
  }
}

function fillFilterForm(filters) {
  ensureOption(filterForm.elements.tag, filters.tag);
  ensureOption(filterForm.elements.category, filters.category);
  ensureOption(filterForm.elements.area, filters.area);
  FILTER_NAMES.forEach((name) => {
    filterForm.elements[name].value = filters[name];
  });
  if (!filters.sort) filterForm.elements.sort.value = DEFAULT_SORT;
  updateFilterIndicators(filters);
}

/** Shows how many "More filters" are active and when Clear is useful. */
function updateFilterIndicators(filters) {
  const hiddenActive = MORE_FILTER_NAMES.filter((name) => filters[name]).length;
  moreFiltersCount.textContent = hiddenActive ? `(${hiddenActive} on)` : '';
  if (hiddenActive) moreFilters.open = true;
  clearButton.hidden = !isFiltered(filters);
}

// ---------- Filter menus from the user's own data ----------

function fillSelect(select, items, firstLabel) {
  const current = select.value;
  const first = document.createElement('option');
  first.value = '';
  first.textContent = firstLabel;
  select.replaceChildren(first);
  items.forEach(({ name, count }) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = `${name} (${count})`;
    select.append(option);
  });
  ensureOption(select, current);
  select.value = current;
}

/** Loads status counts and the categories, cuisines and tags this user has. */
async function loadFacets() {
  const facets = await fetchJson('/api/cookbook/facets');
  fillSelect(filterForm.elements.tag, facets.tags, 'All tags');
  fillSelect(filterForm.elements.category, facets.categories, 'All categories');
  fillSelect(filterForm.elements.area, facets.areas, 'All cuisines');

  filterForm.querySelector('[data-count="all"]').textContent = `(${facets.total})`;
  Object.entries(facets.statuses).forEach(([status, count]) => {
    const span = filterForm.querySelector(`[data-count="${status}"]`);
    if (span) span.textContent = `(${count})`;
  });
  return facets;
}

// ---------- Showing recipes ----------

/** "5 recipes · 2 favourites · 1 tried · 2 want to cook" */
function summaryText(facets) {
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [
    plural(facets.total, 'recipe'),
    plural(facets.statuses.favourite, 'favourite'),
    `${facets.statuses.tried} tried`,
    `${facets.statuses.want_to_cook} want to cook`,
  ].join(' · ');
}

function showEmptyCookbook() {
  filterForm.hidden = true;
  cookbookSummary.textContent = '';
  showState(cookbookStatus, {
    type: 'empty',
    title: 'Your cookbook is empty.',
    message: 'Find a recipe you like and press "Save to my cookbook" on its page.',
    actions: [{ label: 'Search recipes', onClick: () => window.location.assign('/') }],
  });
}

function clearFilters() {
  const filters = { q: '', status: '', rating: '', tag: '', category: '', area: '', sort: filterForm.elements.sort.value };
  fillFilterForm(filters);
  applyFilters();
}

async function loadRecipes(filters) {
  const loadId = ++latestLoadId;
  cookbookList.setAttribute('aria-busy', 'true');
  showState(cookbookStatus, { type: 'loading', title: 'Loading your cookbook…' });

  try {
    const query = toQueryString(filters);
    const data = await fetchJson(`/api/cookbook${query ? `?${query}` : ''}`);
    if (loadId !== latestLoadId) return; // a newer filter change has started

    cookbookList.replaceChildren(...data.recipes.map(createSavedRecipeCard));
    countText.textContent = isFiltered(filters)
      ? `Showing ${data.count} of ${data.total} recipes`
      : `${data.total} saved ${data.total === 1 ? 'recipe' : 'recipes'}`;

    if (data.count === 0) {
      showState(cookbookStatus, {
        type: 'empty',
        title: 'No saved recipes match these filters.',
        message: 'Try removing a filter or searching for a different word.',
        actions: [{ label: 'Clear filters', onClick: clearFilters }],
      });
    } else {
      clearState(cookbookStatus);
    }
  } catch (err) {
    if (loadId !== latestLoadId) return;
    if (err.status === 401) {
      window.location.assign('/login?next=/cookbook');
      return;
    }
    cookbookList.replaceChildren();
    showState(cookbookStatus, {
      type: 'error',
      title: 'Your cookbook did not load.',
      message: err.message,
      actions: [{ label: 'Try again', onClick: () => loadRecipes(filters) }],
    });
  } finally {
    if (loadId === latestLoadId) cookbookList.removeAttribute('aria-busy');
  }
}

/** Reads the form, updates the URL and reloads the list. */
function applyFilters() {
  const filters = readFilters();
  updateFilterIndicators(filters);
  const query = toQueryString(filters);
  const url = `/cookbook${query ? `?${query}` : ''}`;
  if (url !== window.location.pathname + window.location.search) {
    window.history.pushState(null, '', url);
  }
  loadRecipes(filters);
}

// ---------- Events ----------

// Menus and status buttons apply as soon as they change.
filterForm.addEventListener('change', (event) => {
  if (event.target.name !== 'q') applyFilters();
});

// The search box waits until typing pauses for 300 ms.
filterForm.elements.q.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(applyFilters, 300);
});

// Enter in the search box applies straight away instead of reloading the page.
filterForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  applyFilters();
});

clearButton.addEventListener('click', clearFilters);

window.addEventListener('popstate', () => {
  const filters = readFiltersFromUrl();
  fillFilterForm(filters);
  loadRecipes(filters);
});

async function init() {
  showState(cookbookStatus, { type: 'loading', title: 'Loading your cookbook…' });
  try {
    const facets = await loadFacets();
    if (facets.total === 0) {
      showEmptyCookbook();
      return;
    }
    cookbookSummary.textContent = summaryText(facets);
    filterForm.hidden = false;
    // Show "More filters" open on wide screens, folded on phones.
    if (window.matchMedia('(min-width: 48em)').matches) moreFilters.open = true;

    const filters = readFiltersFromUrl();
    fillFilterForm(filters);
    loadRecipes(filters);
  } catch (err) {
    if (err.status === 401) {
      window.location.assign('/login?next=/cookbook');
      return;
    }
    showState(cookbookStatus, {
      type: 'error',
      title: 'Your cookbook did not load.',
      message: err.message,
      actions: [{ label: 'Try again', onClick: init }],
    });
  }
}

init();
