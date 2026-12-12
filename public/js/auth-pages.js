/**
 * Login and registration pages (public/login.html, public/register.html).
 */

/**
 * Where to go after logging in. Uses ?next=/some/page when present, but
 * only for paths on this site, so a link like ?next=https://evil.example
 * cannot send users to another website (open redirect).
 */
function getSafeNextPath() {
  const next = new URLSearchParams(window.location.search).get('next');
  const isLocalPath = next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\');
  return isLocalPath ? next : '/profile';
}

// "Create an account" / "Log in" links keep ?next=, so someone who came
// from "Log in to save this recipe" still returns to that recipe.
(function keepNextOnSwitchLinks() {
  const next = new URLSearchParams(window.location.search).get('next');
  if (!next) return;
  document.querySelectorAll('.form-footer a[href="/login"], .form-footer a[href="/register"]').forEach((link) => {
    link.href = `${link.getAttribute('href')}?next=${encodeURIComponent(getSafeNextPath())}`;
  });
})();

// Already logged in? There is nothing to do on these pages.
authReady.then((user) => {
  if (user) window.location.replace(getSafeNextPath());
});

const alertEl = document.querySelector('[data-form-alert]');

const loginForm = document.getElementById('login-form');
if (loginForm) {
  handleJsonForm(loginForm, {
    url: '/api/auth/login',
    alertEl,
    busyLabel: 'Logging in…',
    validate: ({ identifier, password }) =>
      !identifier.trim() || !password
        ? { error: 'Enter your username or email and your password.' }
        : null,
    onSuccess: () => window.location.assign(getSafeNextPath()),
  });
}

const registerForm = document.getElementById('register-form');
if (registerForm) {
  handleJsonForm(registerForm, {
    url: '/api/auth/register',
    alertEl,
    busyLabel: 'Creating account…',
    validate: ({ password, confirmPassword }) => checkPasswordsMatch(password, confirmPassword),
    onSuccess: () => window.location.assign(getSafeNextPath()),
  });
}
