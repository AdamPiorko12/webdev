/**
 * Authentication API: /api/auth
 *
 *   POST /register  create an account and log in
 *   POST /login     log in with username or email + password
 *   POST /logout    log out
 *   GET  /me        who is logged in? ({ user: null } for visitors)
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const users = require('../models/user-model');
const { startSession, endSession } = require('../utils/session-helpers');
const { authLimiter } = require('../middleware/security');
const {
  clean,
  validateUsername,
  validateEmail,
  validatePassword,
  validateDisplayName,
  collectErrors,
} = require('../utils/validation');

const router = express.Router();

// bcrypt cost factor: each +1 doubles the time needed to hash.
// 12 takes roughly 0.2 to 0.3 seconds, slow enough to resist guessing.
const BCRYPT_ROUNDS = 12;

// Compared against when the username does not exist, so a failed login
// takes the same time whether or not the account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-1', BCRYPT_ROUNDS);

const LOGIN_FAILED = 'Incorrect username/email or password.';

// authLimiter: at most 10 failed attempts per 15 minutes from one address.
router.post('/register', authLimiter, async (req, res) => {
  const body = req.body || {};
  const username = clean(body.username);
  const email = clean(body.email).toLowerCase();
  const displayName = clean(body.displayName);
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const fields = collectErrors({
    username: validateUsername(username),
    email: validateEmail(email),
    displayName: validateDisplayName(displayName),
    password: validatePassword(password),
    confirmPassword: password !== confirmPassword ? 'Passwords do not match.' : null,
  });
  if (fields) {
    return res.status(400).json({ error: 'Please fix the highlighted fields.', fields });
  }

  if (users.isUsernameOrEmailTaken(username, email)) {
    return res.status(409).json({ error: 'That username or email is already registered.' });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const userId = users.create({ username, email, passwordHash, displayName });

  await startSession(req, userId);
  res.status(201).json({ user: users.toPublicUser(users.findById(userId)) });
});

router.post('/login', authLimiter, async (req, res) => {
  const body = req.body || {};
  const identifier = clean(body.identifier);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Enter your username or email and your password.' });
  }

  const user = users.findByLogin(identifier);
  const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  // Same message whether the account is missing or the password is wrong,
  // so the response does not reveal which accounts exist.
  if (!user || !passwordMatches) {
    return res.status(401).json({ error: LOGIN_FAILED });
  }

  await startSession(req, user.id);
  res.json({ user: users.toPublicUser(user) });
});

router.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ message: 'Logged out.' });
});

router.get('/me', (req, res) => {
  const user = req.user ? users.findById(req.user.id) : null;
  res.json({ user: users.toPublicUser(user) });
});

module.exports = router;
