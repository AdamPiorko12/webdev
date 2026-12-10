/**
 * My cookbook page (private/cookbook.html): lists the recipes this user
 * has saved. Data comes from our own database via /api/cookbook, so the
 * page still works when TheMealDB is unavailable.
 */

const cookbookStatus = document.getElementById('cookbook-status');
const cookbookList = document.getElementById('cookbook-list');
const cookbookSummary = document.getElementById('cookbook-summary');

/** "5 recipes · 2 favourites · 1 tried · 2 want to cook" */
function summaryText(recipes) {
  const count = (status) => recipes.filter((r) => r.status === status).length;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [
    plural(recipes.length, 'recipe'),
    plural(count('favourite'), 'favourite'),
    `${count('tried')} tried`,
    `${count('want_to_cook')} want to cook`,
  ].join(' · ');
}

function showEmptyCookbook() {
  cookbookSummary.textContent = '';
  showState(cookbookStatus, {
    type: 'empty',
    title: 'Your cookbook is empty.',
    message: 'Find a recipe you like and press "Save to my cookbook" on its page.',
    actions: [{ label: 'Search recipes', onClick: () => window.location.assign('/') }],
  });
}

async function loadCookbook() {
  cookbookList.replaceChildren();
  cookbookList.setAttribute('aria-busy', 'true');
  showState(cookbookStatus, { type: 'loading', title: 'Loading your cookbook…' });

  try {
    const { recipes } = await fetchJson('/api/cookbook');
    if (recipes.length === 0) {
      showEmptyCookbook();
      return;
    }
    clearState(cookbookStatus);
    cookbookSummary.textContent = summaryText(recipes);
    cookbookList.append(...recipes.map(createSavedRecipeCard));
  } catch (err) {
    if (err.status === 401) {
      window.location.assign('/login?next=/cookbook');
      return;
    }
    showState(cookbookStatus, {
      type: 'error',
      title: 'Your cookbook did not load.',
      message: err.message,
      actions: [{ label: 'Try again', onClick: loadCookbook }],
    });
  } finally {
    cookbookList.removeAttribute('aria-busy');
  }
}

loadCookbook();
