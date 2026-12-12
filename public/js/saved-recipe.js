/**
 * Edit one saved recipe (private/saved-recipe.html, /cookbook/recipe?id=5):
 * cooking status, rating, tags and notes, or remove it from the cookbook.
 */

const savedId = new URLSearchParams(window.location.search).get('id') || '';
const pageStatus = document.getElementById('saved-status');
const editSection = document.getElementById('saved-recipe');
const editForm = document.getElementById('edit-form');
const editAlert = document.getElementById('edit-alert');
const removeButton = document.getElementById('remove-button');
const removeAlert = document.getElementById('remove-alert');

/** Highlights stars up to the chosen rating (the radios stay the real input). */
function updateStarHighlight() {
  const checked = editForm.querySelector('input[name="rating"]:checked');
  const value = checked ? Number(checked.value) || 0 : 0;
  editForm.querySelectorAll('.star-rating label[data-star]').forEach((label) => {
    label.classList.toggle('is-lit', Number(label.dataset.star) <= value);
  });
}

/** "2026-12-05 21:02:27" (UTC, from SQLite) -> "5 Dec 2026, 21:02" in local time */
function formatDateTime(sqliteDate) {
  const date = parseSqliteDate(sqliteDate);
  return date
    ? date.toLocaleString('en-IE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';
}

/** Puts the saved recipe's data into the header and the form. */
function showSavedRecipe(saved) {
  document.title = `${saved.name} | My cookbook | RecipeShelf`;
  document.getElementById('saved-title').textContent = saved.name;
  document.getElementById('saved-meta').textContent = recipeMetaText(saved);
  document.getElementById('saved-updated').textContent = `Last changed ${formatDateTime(saved.updatedAt)}`;

  const fullRecipeLink = document.getElementById('full-recipe-link');
  fullRecipeLink.href = `/recipe?id=${encodeURIComponent(saved.mealId)}`;

  const img = document.getElementById('saved-image');
  if (img) {
    img.alt = `Photo of ${saved.name}`;
    setRecipeImage(img, saved.thumb, 'small');
  }

  editForm.elements.status.value = saved.status;
  editForm.elements.rating.value = saved.rating ? String(saved.rating) : '';
  editForm.elements.tags.value = saved.tags.join(', ');
  editForm.elements.notes.value = saved.notes;
  updateStarHighlight();
}

/** "Your tags" buttons: clicking one adds it to the tags box. */
async function loadTagSuggestions() {
  const container = document.getElementById('tag-suggestions');
  try {
    const { tags } = await fetchJson('/api/cookbook/tags');
    if (tags.length === 0) return;

    const list = el('ul', '', 'chip-list');
    list.setAttribute('aria-label', 'Your tags');
    tags.forEach(({ name }) => {
      const button = el('button', `+ ${name}`, 'chip');
      button.type = 'button';
      button.addEventListener('click', () => {
        const input = editForm.elements.tags;
        const current = input.value.split(',').map((t) => t.trim()).filter(Boolean);
        if (!current.some((t) => t.toLowerCase() === name.toLowerCase())) {
          input.value = [...current, name].join(', ');
        }
        input.focus();
      });
      const item = el('li');
      item.append(button);
      list.append(item);
    });
    container.replaceChildren(el('span', 'Your tags:', 'quick-label'), list);
  } catch {
    // Suggestions are optional; the tags box still works without them.
  }
}

async function loadSavedRecipe() {
  if (!/^\d{1,10}$/.test(savedId)) {
    showState(pageStatus, {
      type: 'error',
      title: 'No saved recipe was selected.',
      message: 'Open a recipe from your cookbook.',
      actions: [{ label: 'Open my cookbook', onClick: () => window.location.assign('/cookbook') }],
    });
    return;
  }

  showState(pageStatus, { type: 'loading', title: 'Loading…' });
  try {
    const { savedRecipe } = await fetchJson(`/api/cookbook/${savedId}`);
    showSavedRecipe(savedRecipe);
    clearState(pageStatus);
    editSection.hidden = false;
    loadTagSuggestions();
  } catch (err) {
    if (err.status === 401) {
      window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const notFound = err.status === 404;
    showState(pageStatus, {
      type: notFound ? 'empty' : 'error',
      title: notFound ? 'This recipe is not in your cookbook.' : 'This page did not load.',
      message: notFound ? 'It may have been removed.' : err.message,
      actions: notFound
        ? [{ label: 'Open my cookbook', onClick: () => window.location.assign('/cookbook') }]
        : [{ label: 'Try again', onClick: loadSavedRecipe }],
    });
  }
}

editForm.addEventListener('change', (event) => {
  if (event.target.name === 'rating') updateStarHighlight();
});

handleJsonForm(editForm, {
  url: `/api/cookbook/${encodeURIComponent(savedId)}`,
  method: 'PATCH',
  alertEl: editAlert,
  busyLabel: 'Saving…',
  onSuccess: ({ savedRecipe, message }) => {
    showSavedRecipe(savedRecipe);
    showAlert(editAlert, message, 'success');
    loadTagSuggestions();
  },
});

// Removing takes two clicks, so it cannot happen by accident.
let removeArmed = false;
removeButton.addEventListener('click', async () => {
  hideAlert(removeAlert);
  if (!removeArmed) {
    removeArmed = true;
    removeButton.textContent = 'Click again to remove it';
    removeButton.classList.add('is-armed');
    return;
  }

  removeButton.disabled = true;
  removeButton.textContent = 'Removing…';
  try {
    await sendJson(`/api/cookbook/${encodeURIComponent(savedId)}`, 'DELETE');
    window.location.assign('/cookbook?notice=recipe-removed');
  } catch (err) {
    removeArmed = false;
    removeButton.disabled = false;
    removeButton.textContent = 'Remove from cookbook';
    removeButton.classList.remove('is-armed');
    showAlert(removeAlert, err.message);
  }
});

// Clicking anywhere else cancels a half-finished removal.
document.addEventListener('click', (event) => {
  if (removeArmed && event.target !== removeButton) {
    removeArmed = false;
    removeButton.textContent = 'Remove from cookbook';
    removeButton.classList.remove('is-armed');
  }
});

loadSavedRecipe();
