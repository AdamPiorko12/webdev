/**
 * Shared frontend script, loaded first on every page.
 * - fetchJson() / sendJson(): async helpers for talking to our API
 * - Login state: authReady resolves to the logged-in user (or null)
 *   and shows the right navigation links
 * - Mobile navigation toggle, current page highlight, footer year
 * - One-off notices (e.g. "You have been logged out")
 * - Service status check on the About page
 *
 * Other page scripts are loaded after this one (all with `defer`), so
 * they can use fetchJson, sendJson and authReady.
 */

// Tells the CSS that JavaScript is available (used by the mobile menu).
document.documentElement.classList.add('js');

/**
 * Fetches JSON from our own backend with a timeout.
 * Throws an Error with a user-friendly message if the request fails,
 * times out or returns a non-2xx status. When the server sends
 * per-field validation messages they are available as error.fields.
 */
async function fetchJson(url, { timeoutMs = 8000, ...options } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      // Body was empty or not JSON; handled below.
    }

    if (!response.ok) {
      const message = (data && data.error) || `Request failed (${response.status}).`;
      const error = new Error(message);
      error.status = response.status;
      error.fields = (data && data.fields) || {};
      throw error;
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('The request took too long. Please try again.');
    }
    if (err instanceof TypeError) {
      // fetch() throws TypeError when the network is unreachable.
      throw new Error('Could not reach the server. Check your connection.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * SQLite stores times as "2026-12-05 21:02:27" in UTC. Returns a Date,
 * or null if the text is not a valid date.
 */
function parseSqliteDate(text) {
  const date = new Date(`${String(text).replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Sends `data` as JSON with the given method (POST, PUT, DELETE). */
function sendJson(url, method, data = {}) {
  return fetchJson(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

/** Shows or hides nav items marked data-auth="guest" / data-auth="user". */
function updateAuthNav(user) {
  document.querySelectorAll('[data-auth]').forEach((item) => {
    const forUser = item.dataset.auth === 'user';
    item.hidden = user ? !forUser : forUser;
  });
}

/**
 * Resolves to the logged-in user object, or null for visitors.
 * Started immediately so the nav updates as early as possible.
 */
const authReady = fetchJson('/api/auth/me')
  .then((data) => {
    const user = (data && data.user) || null;
    updateAuthNav(user);
    return user;
  })
  .catch(() => null); // if the check fails, behave as a visitor

function initLogoutButtons() {
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-logout]');
    if (!button) return;
    button.disabled = true;
    try {
      await sendJson('/api/auth/logout', 'POST');
      window.location.assign('/?notice=logged-out');
    } catch (err) {
      button.disabled = false;
      showNotice(err.message, 'error');
    }
  });
}

// Fixed messages for ?notice=... in the URL. Only these keys are shown,
// so the URL cannot be used to inject text into the page.
const NOTICES = {
  'logged-out': 'You have been logged out.',
  'account-deleted': 'Your account has been deleted.',
  'recipe-removed': 'The recipe was removed from your cookbook.',
};

/** Shows a dismissible message at the top of the main content. */
function showNotice(message, type = 'success') {
  const main = document.getElementById('main');
  if (!main) return;
  const notice = document.createElement('div');
  notice.className = `container page-notice alert alert--${type}`;
  notice.setAttribute('role', type === 'error' ? 'alert' : 'status');
  notice.textContent = message;
  main.prepend(notice);
}

function showNoticeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const message = NOTICES[params.get('notice')];
  if (!message) return;
  showNotice(message);
  // Remove ?notice= so refreshing the page doesn't show it again.
  params.delete('notice');
  const query = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''));
}

function initNavToggle() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  };

  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

  toggle.addEventListener('click', () => {
    setOpen(!isOpen());
  });

  // Close the menu with Escape and return focus to the button.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Close it when tapping outside the header, or choosing a link.
  document.addEventListener('click', (event) => {
    if (isOpen() && !event.target.closest('.site-header')) setOpen(false);
  });
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  // On wider screens the menu is always shown, so reset the toggle.
  window.matchMedia('(min-width: 48em)').addEventListener('change', (event) => {
    if (event.matches) setOpen(false);
  });
}

/**
 * Marks the nav link for the current section, e.g. "My cookbook" on both
 * /cookbook and /cookbook/recipe, and "Home" on the recipe page.
 */
function markCurrentNavLink() {
  const current = window.location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  const section = current === '/recipe' ? '/' : current;
  document.querySelectorAll('.nav-list a').forEach((link) => {
    const linkPath = link.getAttribute('href').replace(/\/$/, '') || '/';
    const matches = linkPath === '/' ? section === '/' : section === linkPath || section.startsWith(`${linkPath}/`);
    if (matches) link.setAttribute('aria-current', 'page');
  });
}

function setFooterYear() {
  document.querySelectorAll('[data-year]').forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
}

/** About page: shows whether the server and database are responding. */
async function initServiceStatus() {
  const box = document.getElementById('server-status');
  if (!box) return;
  const text = box.querySelector('.status-text');

  box.className = 'status is-loading';
  text.textContent = 'Checking server…';

  try {
    const data = await fetchJson('/api/health', { timeoutMs: 5000 });
    const ok = data && data.status === 'ok';
    box.className = `status ${ok ? 'is-ok' : 'is-error'}`;
    text.textContent = ok ? 'Server and database are online.' : 'The server reported a problem.';
  } catch (err) {
    box.className = 'status is-error';
    text.textContent = err.message;
  }
}

// Scripts with `defer` run after the HTML is parsed, so the DOM is ready.
initNavToggle();
initLogoutButtons();
markCurrentNavLink();
setFooterYear();
showNoticeFromUrl();
initServiceStatus();
