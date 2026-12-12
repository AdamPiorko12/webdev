/**
 * Password hashing in one place, so every route uses the same settings.
 * bcryptjs is a pure-JavaScript bcrypt: nothing to compile on install.
 */
const bcrypt = require('bcryptjs');

// Cost factor: each +1 doubles the time needed to hash. 12 takes roughly
// 0.2 to 0.3 seconds, slow enough to make guessing passwords expensive.
const BCRYPT_ROUNDS = 12;

// Compared against when an account does not exist, so a failed login
// takes the same time whether or not the username is real.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-1', BCRYPT_ROUNDS);

function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * True if `password` matches `hash`. Pass hash = null for a missing
 * account: the check still runs (against DUMMY_HASH) and returns false.
 */
async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || password.length === 0) return false;
  const matches = await bcrypt.compare(password, hash || DUMMY_HASH);
  return Boolean(hash) && matches;
}

module.exports = { hashPassword, verifyPassword };
