/**
 * Authentication middleware.
 *
 * loadUser:        runs on every request. If the session has a userId,
 *                  loads that user into req.user (or ends a stale session).
 * requireAuth:     for /api routes. Answers 401 JSON when not logged in.
 * requireAuthPage: for private HTML pages. Redirects to /login instead.
 */
const users = require('../models/user-model');

function loadUser(req, res, next) {
  req.user = null;
  const userId = req.session && req.session.userId;
  if (!userId) return next();

  const user = users.findById(userId);
  if (user) {
    req.user = { id: user.id, username: user.username };
    return next();
  }

  // The account no longer exists (e.g. it was deleted): end the session.
  req.session.destroy(() => next());
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }
  next();
}

function requireAuthPage(req, res, next) {
  if (!req.user) {
    const nextPath = encodeURIComponent(req.originalUrl);
    return res.redirect(`/login?next=${nextPath}`);
  }
  next();
}

module.exports = { loadUser, requireAuth, requireAuthPage };
