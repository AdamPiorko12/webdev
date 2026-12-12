/**
 * Profile API: /api/profile (every route requires login)
 *
 *   GET    /           view my profile
 *   PUT    /           edit email, display name and bio
 *   PUT    /password   change password (needs current password)
 *   DELETE /           delete my account (needs password)
 *
 * The user id always comes from the session (req.user.id), never from
 * the request, so users can only read and change their own account.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const users = require('../models/user-model');
const { requireAuth } = require('../middleware/auth');
const { startSession, endSession } = require('../utils/session-helpers');
const { passwordLimiter } = require('../middleware/security');
const {
  clean,
  validateEmail,
  validatePassword,
  validateDisplayName,
  validateBio,
  collectErrors,
} = require('../utils/validation');

const router = express.Router();
const BCRYPT_ROUNDS = 12;

router.use(requireAuth);

router.get('/', (req, res) => {
  res.json({ user: users.toPublicUser(users.findById(req.user.id)) });
});

router.put('/', (req, res) => {
  const body = req.body || {};
  const email = clean(body.email).toLowerCase();
  const displayName = clean(body.displayName);
  const bio = clean(body.bio);

  const fields = collectErrors({
    email: validateEmail(email),
    displayName: validateDisplayName(displayName),
    bio: validateBio(bio),
  });
  if (fields) {
    return res.status(400).json({ error: 'Please fix the highlighted fields.', fields });
  }

  if (users.isEmailTaken(email, req.user.id)) {
    return res.status(409).json({
      error: 'That email is already used by another account.',
      fields: { email: 'That email is already used by another account.' },
    });
  }

  users.updateProfile(req.user.id, { email, displayName, bio });
  res.json({ message: 'Profile saved.', user: users.toPublicUser(users.findById(req.user.id)) });
});

router.put('/password', passwordLimiter, async (req, res) => {
  const body = req.body || {};
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const user = users.findById(req.user.id);
  const currentOk = currentPassword && (await bcrypt.compare(currentPassword, user.password_hash));

  const fields = collectErrors({
    currentPassword: currentOk ? null : 'Current password is incorrect.',
    newPassword: validatePassword(newPassword),
    confirmPassword: newPassword !== confirmPassword ? 'Passwords do not match.' : null,
  });
  if (fields) {
    return res.status(400).json({ error: 'Please fix the highlighted fields.', fields });
  }

  users.updatePassword(user.id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));

  // Log out every other device that was logged in with the old password,
  // and give this browser a fresh session id.
  req.sessionStore.destroyUserSessions(user.id);
  await startSession(req, user.id);
  res.json({ message: 'Password changed. Any other devices have been logged out.' });
});

router.delete('/', passwordLimiter, async (req, res) => {
  const body = req.body || {};
  const password = typeof body.password === 'string' ? body.password : '';

  const user = users.findById(req.user.id);
  const passwordOk = password && (await bcrypt.compare(password, user.password_hash));
  if (!passwordOk) {
    return res.status(400).json({
      error: 'Password is incorrect.',
      fields: { password: 'Password is incorrect.' },
    });
  }

  users.remove(user.id);
  req.sessionStore.destroyUserSessions(user.id); // other devices too
  await endSession(req, res);
  res.json({ message: 'Your account has been deleted.' });
});

module.exports = router;
