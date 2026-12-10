/**
 * Shared helpers for the personal cookbook pages.
 * Needs recipes-ui.js (el, setRecipeImage, recipeMetaText) loaded first.
 */

/** Database status keys -> labels shown to users. */
const STATUS_LABELS = {
  want_to_cook: 'Want to cook',
  tried: 'Tried',
  favourite: 'Favourite',
};

/** A small status badge, e.g. "Favourite". */
function createStatusBadge(status) {
  return el('span', STATUS_LABELS[status] || status, `status-badge status-badge--${status}`);
}

/**
 * Star rating shown as text, e.g. ★★★★☆, with a screen-reader label
 * "Rated 4 out of 5". Returns null when there is no rating.
 */
function createRatingStars(rating) {
  if (!rating) return null;
  const stars = el('span', '', 'rating-stars');
  stars.setAttribute('role', 'img');
  stars.setAttribute('aria-label', `Rated ${rating} out of 5`);
  stars.textContent = '★'.repeat(rating) + '☆'.repeat(5 - rating);
  return stars;
}

/** A card for one saved recipe, linking to its edit page. */
function createSavedRecipeCard(saved) {
  const item = el('li', '', 'recipe-card saved-card');
  const link = el('a', '', 'recipe-card-link');
  link.href = `/cookbook/recipe?id=${encodeURIComponent(saved.id)}`;

  const img = document.createElement('img');
  img.alt = '';
  img.width = 350;
  img.height = 350;
  img.loading = 'lazy';
  img.decoding = 'async';
  link.append(img);
  setRecipeImage(img, saved.thumb, 'small');

  const body = el('div', '', 'recipe-card-body');
  const topRow = el('div', '', 'saved-card-row');
  topRow.append(createStatusBadge(saved.status));
  const stars = createRatingStars(saved.rating);
  if (stars) topRow.append(stars);
  body.append(topRow);

  body.append(el('h3', saved.name, 'recipe-card-title'));
  const meta = recipeMetaText(saved);
  if (meta) body.append(el('p', meta, 'recipe-card-meta'));

  if (saved.tags.length > 0) {
    const tags = el('ul', '', 'mini-tags');
    tags.setAttribute('role', 'list');
    tags.setAttribute('aria-label', 'Tags');
    saved.tags.forEach((tag) => tags.append(el('li', tag)));
    body.append(tags);
  }

  if (saved.notes) {
    const preview = saved.notes.length > 90 ? `${saved.notes.slice(0, 90).trim()}…` : saved.notes;
    body.append(el('p', preview, 'saved-card-notes'));
  }

  link.append(body);
  item.append(link);
  return item;
}
