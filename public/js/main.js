/**
 * Shared frontend script, loaded on every page.
 * - Mobile navigation toggle
 * - Highlights the current page in the navigation
 * - Footer year
 * - fetchJson(): a small async helper reused by later stages
 * - Service status check on the About page
 */

// Tells the CSS that JavaScript is available (used by the mobile menu).
document.documentElement.classList.add('js');

/**
 * Fetches JSON from our own backend with a timeout.
 * Throws an Error with a user-friendly message if the request fails,
 * times out or returns a non-2xx status.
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

function initNavToggle() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  };

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  // Close the menu with Escape and return focus to the button.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });
}

function markCurrentNavLink() {
  const current = window.location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  document.querySelectorAll('.nav-list a').forEach((link) => {
    const linkPath = link.getAttribute('href').replace(/\/$/, '') || '/';
    if (linkPath === current) {
      link.setAttribute('aria-current', 'page');
    }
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

document.addEventListener('DOMContentLoaded', () => {
  initNavToggle();
  markCurrentNavLink();
  setFooterYear();
  initServiceStatus();
});
