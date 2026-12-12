/**
 * Shared building blocks for showing recipes, used by the search page
 * (search.js) and the recipe page (recipe.js), and later the cookbook.
 *
 * Everything is built with document.createElement and textContent, never
 * innerHTML, so text from the API can never run as HTML (XSS protection).
 */

/** Short helper: el('p', 'text', 'class-name') */
function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/**
 * TheMealDB serves smaller copies of each photo at <image>/small and
 * <image>/medium. If a smaller copy fails to load, fall back to the
 * full-size photo, and if that fails too, show a plain placeholder.
 */
function setRecipeImage(img, url, size = 'small') {
  if (!url) {
    img.replaceWith(el('div', 'No photo', 'recipe-image-missing'));
    return;
  }
  img.src = size ? `${url}/${size}` : url;
  img.addEventListener('error', function handleError() {
    if (img.src !== url) {
      img.src = url;
    } else {
      img.removeEventListener('error', handleError);
      img.replaceWith(el('div', 'No photo', 'recipe-image-missing'));
    }
  });
}

/** "Chicken · Japanese" (skips anything missing). */
function recipeMetaText(recipe) {
  return [recipe.category, recipe.area].filter(Boolean).join(' · ');
}

/** A result card linking to the recipe page. */
function createRecipeCard(recipe) {
  const item = el('li', '', 'recipe-card');
  const link = el('a', '', 'recipe-card-link');
  link.href = `/recipe?id=${encodeURIComponent(recipe.id)}`;

  const img = document.createElement('img');
  img.alt = ''; // the recipe name is right below, so the image is decorative
  img.width = 350;
  img.height = 350;
  img.loading = 'lazy';
  img.decoding = 'async';
  link.append(img);
  setRecipeImage(img, recipe.thumb, 'small');

  const body = el('div', '', 'recipe-card-body');
  body.append(el('h3', recipe.name, 'recipe-card-title'));
  const meta = recipeMetaText(recipe);
  if (meta) body.append(el('p', meta, 'recipe-card-meta'));
  link.append(body);

  item.append(link);
  return item;
}

/**
 * Shows a loading, error, empty or info message inside `container`.
 *   type:    'loading' | 'error' | 'empty' | 'info'
 *   title:   bold first line
 *   message: optional second line
 *   actions: optional [{ label, onClick }] buttons, e.g. "Try again"
 */
function showState(container, { type, title, message = '', actions = [] }) {
  container.replaceChildren();
  const box = el('div', '', `state state--${type}`);
  if (type === 'loading') box.append(el('span', '', 'spinner'));

  const textBox = el('div', '', 'state-text');
  textBox.append(el('p', title, 'state-title'));
  if (message) textBox.append(el('p', message, 'state-message'));

  if (actions.length > 0) {
    const row = el('div', '', 'state-actions');
    actions.forEach(({ label, onClick }) => {
      const button = el('button', label, 'button button--secondary');
      button.type = 'button';
      button.addEventListener('click', onClick);
      row.append(button);
    });
    textBox.append(row);
  }

  box.append(textBox);
  container.append(box);
}

function clearState(container) {
  container.replaceChildren();
}

/**
 * A <select> can only show a value it has an option for. Used when a value
 * arrives from the URL before (or without) the menu's options, so the
 * filter is not silently lost; the server says if the value is not valid.
 */
function ensureOption(select, value, label = value) {
  if (value && ![...select.options].some((option) => option.value === value)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.append(option);
  }
}
