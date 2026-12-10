/**
 * "Save to my cookbook" panel on the public recipe page.
 *
 *   Visitors:               a link to log in (and come back here)
 *   Logged in, not saved:   a Save button
 *   Logged in, saved:       current status and a link to edit it
 *
 * Waits for recipe.js to announce the recipe with a 'recipe:loaded' event.
 */

const savePanel = document.getElementById('save-panel');

function showLoginPrompt() {
  const here = window.location.pathname + window.location.search;
  const link = el('a', 'Log in to save this recipe', 'button');
  link.href = `/login?next=${encodeURIComponent(here)}`;

  savePanel.replaceChildren(
    el('p', 'Keep it in your own cookbook with notes, a rating and tags.', 'save-panel-text'),
    link
  );
}

function showSaved(saved, justSaved = false) {
  const message = el('p', '', 'save-panel-text save-panel-text--saved');
  message.append(
    document.createTextNode(justSaved ? '✓ Saved to your cookbook as ' : '✓ In your cookbook: '),
    createStatusBadge(saved.status)
  );

  const editLink = el('a', 'Add notes, rating and tags', 'button');
  editLink.href = `/cookbook/recipe?id=${encodeURIComponent(saved.id)}`;
  const cookbookLink = el('a', 'Open my cookbook', 'button button--secondary');
  cookbookLink.href = '/cookbook';

  const actions = el('div', '', 'save-panel-actions');
  actions.append(editLink, cookbookLink);
  savePanel.replaceChildren(message, actions);
}

function showSaveButton(recipe, errorMessage = '') {
  const button = el('button', 'Save to my cookbook', 'button');
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const { savedRecipe } = await sendJson('/api/cookbook', 'POST', { mealId: recipe.id });
      showSaved(savedRecipe, true);
    } catch (err) {
      // 409: it was already saved (e.g. in another tab), so show that state.
      if (err.status === 409) {
        loadSaveState(recipe);
        return;
      }
      showSaveButton(recipe, err.message);
    }
  });

  savePanel.replaceChildren(button);
  if (errorMessage) savePanel.append(el('p', errorMessage, 'field-error'));
}

async function loadSaveState(recipe) {
  const user = await authReady;
  if (!user) {
    showLoginPrompt();
    return;
  }

  try {
    const { savedRecipe } = await fetchJson(`/api/cookbook/meal/${encodeURIComponent(recipe.id)}`);
    if (savedRecipe) showSaved(savedRecipe);
    else showSaveButton(recipe);
  } catch (err) {
    // The recipe itself loaded fine, so still offer the button.
    showSaveButton(recipe, `Could not check your cookbook: ${err.message}`);
  }
}

document.addEventListener('recipe:loaded', (event) => loadSaveState(event.detail));
