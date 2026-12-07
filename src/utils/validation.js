/**
 * Server-side input validation for account data.
 * The browser also checks some of these rules, but only the server's
 * checks can be trusted, because requests can be sent without a browser.
 *
 * Each validator returns an error message (string), or null when valid.
 */

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
// Practical email check: something@something.something, no spaces.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LIMITS = {
  passwordMin: 8,
  passwordMaxBytes: 72, // bcrypt ignores anything after 72 bytes
  displayNameMax: 50,
  bioMax: 500,
  emailMax: 254,
};

/** Trims strings; turns anything that is not a string into ''. */
function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateUsername(username) {
  if (!username) return 'Username is required.';
  if (!USERNAME_PATTERN.test(username)) {
    return 'Username must be 3 to 30 characters: letters, numbers and underscores only.';
  }
  return null;
}

function validateEmail(email) {
  if (!email) return 'Email is required.';
  if (email.length > LIMITS.emailMax || !EMAIL_PATTERN.test(email)) {
    return 'Enter a valid email address.';
  }
  return null;
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length === 0) return 'Password is required.';
  if (password.length < LIMITS.passwordMin) {
    return `Password must be at least ${LIMITS.passwordMin} characters.`;
  }
  if (Buffer.byteLength(password, 'utf8') > LIMITS.passwordMaxBytes) {
    return `Password must be at most ${LIMITS.passwordMaxBytes} characters.`;
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

function validateDisplayName(displayName) {
  if (displayName.length > LIMITS.displayNameMax) {
    return `Display name must be at most ${LIMITS.displayNameMax} characters.`;
  }
  return null;
}

function validateBio(bio) {
  if (bio.length > LIMITS.bioMax) return `Bio must be at most ${LIMITS.bioMax} characters.`;
  return null;
}

/**
 * Runs several checks and collects the failures.
 * Usage: collectErrors({ email: validateEmail(email), ... })
 * Returns null when every check passed, otherwise { field: message }.
 */
function collectErrors(checks) {
  const errors = {};
  for (const [field, message] of Object.entries(checks)) {
    if (message) errors[field] = message;
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

module.exports = {
  LIMITS,
  clean,
  validateUsername,
  validateEmail,
  validatePassword,
  validateDisplayName,
  validateBio,
  collectErrors,
};
