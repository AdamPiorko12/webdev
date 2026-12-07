/**
 * Promise wrappers around express-session's callback methods, so routes
 * can simply `await startSession(req, user)`.
 */
const config = require('../config');

/**
 * Logs a user in. The session id is regenerated first so an attacker
 * cannot plant a session id before login and reuse it afterwards
 * (session fixation).
 */
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

/** Logs the user out: deletes the session row and clears the cookie. */
function endSession(req, res) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => {
      if (err) return reject(err);
      res.clearCookie(config.sessionCookieName, { path: '/' });
      resolve();
    });
  });
}

module.exports = { startSession, endSession };
