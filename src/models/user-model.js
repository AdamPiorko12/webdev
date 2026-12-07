/**
 * All SQL for the users table lives here, so routes never build queries.
 * Every query uses ? placeholders (parameterised), never string building.
 */
const db = require('../db/connection');

const statements = {
  findById: db.prepare('SELECT * FROM users WHERE id = ?'),
  // username and email are COLLATE NOCASE, so this match ignores case.
  findByLogin: db.prepare('SELECT * FROM users WHERE username = ? OR email = ?'),
  findByEmail: db.prepare('SELECT id FROM users WHERE email = ?'),
  findByUsernameOrEmail: db.prepare('SELECT id FROM users WHERE username = ? OR email = ?'),
  create: db.prepare(
    'INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)'
  ),
  updateProfile: db.prepare(
    `UPDATE users SET email = ?, display_name = ?, bio = ?, updated_at = datetime('now')
     WHERE id = ?`
  ),
  updatePassword: db.prepare(
    "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?"
  ),
  remove: db.prepare('DELETE FROM users WHERE id = ?'),
};

/**
 * The only user fields that are ever sent to the browser.
 * password_hash is deliberately left out.
 */
function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name || '',
    bio: row.bio || '',
    createdAt: row.created_at,
  };
}

module.exports = {
  toPublicUser,

  findById(id) {
    return statements.findById.get(id);
  },

  findByLogin(identifier) {
    return statements.findByLogin.get(identifier, identifier);
  },

  /** True if the email belongs to a different user than `exceptUserId`. */
  isEmailTaken(email, exceptUserId) {
    const row = statements.findByEmail.get(email);
    return Boolean(row && row.id !== exceptUserId);
  },

  isUsernameOrEmailTaken(username, email) {
    return Boolean(statements.findByUsernameOrEmail.get(username, email));
  },

  /** Returns the new user's id. */
  create({ username, email, passwordHash, displayName }) {
    const result = statements.create.run(username, email, passwordHash, displayName || null);
    return Number(result.lastInsertRowid);
  },

  updateProfile(id, { email, displayName, bio }) {
    statements.updateProfile.run(email, displayName || null, bio || null, id);
  },

  updatePassword(id, passwordHash) {
    statements.updatePassword.run(passwordHash, id);
  },

  /** Deleting a user also deletes their saved recipes and tags (ON DELETE CASCADE). */
  remove(id) {
    statements.remove.run(id);
  },
};
