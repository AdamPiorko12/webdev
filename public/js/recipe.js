/**
 * Recipe page: /recipe?id=52772 (public, no login needed).
 * Loads one recipe from our API and fills in public/recipe.html.
 */

const recipeStatus = document.getElementById('recipe-status');
const recipeArticle = document.getElementById('recipe');
const backLink = document.getElementById('back-link');

/**
 * If the visitor came from our search page, "Back to search" returns to
 * the same results (the search is stored in that page's URL).
 */
function setupBackLink() {
  try {
    const from = new URL(document.referrer);
    if (from.origin === window.location.origin && from.pathname === '/' && from.search) {
      backLink.href = from.pathname + from.search;
      backLink.textContent = '← Back to results';
    }
  } catch {
    // No referrer, or not a valid URL: keep the default link to the home page.
  }
}

function renderMeta(recipe) {
  const list = document.getElementById('recipe-meta');
  // Skip tags that repeat the category or cuisine (e.g. category "Pasta", tag "Pasta").
  const shown = [recipe.category, recipe.area].filter(Boolean).map((t) => t.toLowerCase());
  const extraTags = recipe.tags.filter((tag) => !shown.includes(tag.toLowerCase()));
  const items = [
    recipe.category && { text: recipe.category, className: 'tag tag--category' },
    recipe.area && { text: recipe.area, className: 'tag tag--area' },
    ...extraTags.map((tag) => ({ text: tag, className: 'tag' })),
  ].filter(Boolean);

  list.replaceChildren(...items.map(({ text, className }) => el('li', text, className)));
}

function renderLinks(recipe) {
  const container = document.getElementById('recipe-links');
  container.replaceChildren();
  const links = [
    recipe.youtube && { href: recipe.youtube, text: 'Watch the video on YouTube' },
    recipe.source && { href: recipe.source, text: 'View the original recipe' },
  ].filter(Boolean);

  links.forEach(({ href, text }) => {
    const link = el('a', text, 'button button--secondary');
    link.href = href; // the server only sends http(s) links
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    container.append(link);
  });
  container.hidden = links.length === 0;
}

function renderIngredients(recipe) {
  const list = document.getElementById('ingredient-list');
  list.replaceChildren(
    ...recipe.ingredients.map(({ name, measure }) => {
      const item = el('li', '', 'ingredient');

      // Small picture of the ingredient from TheMealDB; hidden if missing.
      const img = document.createElement('img');
      img.src = `https://www.themealdb.com/images/ingredients/${encodeURIComponent(name)}-small.png`;
      img.alt = '';
      img.width = 40;
      img.height = 40;
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove());

      const label = el('span', '', 'ingredient-text');
      if (measure) label.append(el('strong', `${measure} `));
      label.append(document.createTextNode(name));

      item.append(img, label);
      return item;
    })
  );
}

function renderSteps(recipe) {
  const list = document.getElementById('step-list');
  list.replaceChildren(...recipe.steps.map((step) => el('li', step)));
}

function renderRecipe(recipe) {
  document.title = `${recipe.name} | RecipeShelf`;
  document.getElementById('recipe-title').textContent = recipe.name;

  const img = document.getElementById('recipe-image');
  img.alt = `Photo of ${recipe.name}`;
  setRecipeImage(img, recipe.thumb, 'medium');

  renderMeta(recipe);
  renderLinks(recipe);
  renderIngredients(recipe);
  renderSteps(recipe);

  clearState(recipeStatus);
  recipeArticle.hidden = false;

  // Lets other scripts (e.g. the Save to cookbook button) react to the recipe.
  document.dispatchEvent(new CustomEvent('recipe:loaded', { detail: recipe }));
}

async function loadRecipe() {
  const id = new URLSearchParams(window.location.search).get('id') || '';

  if (!/^\d{1,10}$/.test(id)) {
    showState(recipeStatus, {
      type: 'error',
      title: 'No recipe was selected.',
      message: 'Search for a recipe and choose one from the results.',
    });
    return;
  }

  recipeArticle.hidden = true;
  showState(recipeStatus, { type: 'loading', title: 'Loading recipe…' });

  try {
    const { recipe } = await fetchJson(`/api/recipes/${id}`);
    renderRecipe(recipe);
  } catch (err) {
    if (err.status === 404) {
      showState(recipeStatus, {
        type: 'empty',
        title: 'We could not find that recipe.',
        message: 'It may have been removed. Try searching for something similar.',
      });
      return;
    }
    showState(recipeStatus, {
      type: 'error',
      title: 'Sorry, the recipe did not load.',
      message: err.message,
      actions: [{ label: 'Try again', onClick: loadRecipe }],
    });
  }
}

setupBackLink();
loadRecipe();
