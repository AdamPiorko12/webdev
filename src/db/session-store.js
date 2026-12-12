/**
 * Session store for express-session that saves sessions in SQLite
 * (the `sessions` table in database/schema.sql).
 *
 * The default MemoryStore loses every login when the server restarts
 * and leaks memory, so it is not suitable for this app.
 *
 * express-session calls these methods for us:
 *   get(sid)     load a session when a request arrives
 *   set(sid)     save a session after it changes
 *   touch(sid)   extend the expiry of an unchanged session
 *   destroy(sid) delete a session on logout
 */
const session = require('express-session');

const CLEANUP_INTERVAL_MS = 15 * 60 * 1000; // remove expired rows every 15 minutes
const DEFAULT_LIFETIME_MS = 24 * 60 * 60 * 1000;

// Some express-session calls pass no callback; this keeps the code tidy.
const noop = () => {};

class SqliteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.statements = {
      get: db.prepare('SELECT sess FROM sessions WHERE sid = ? AND expires > ?'),
      set: db.prepare(
        `INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)
         ON CONFLICT (sid) DO UPDATE SET sess = excluded.sess, expires = excluded.expires`
      ),
      touch: db.prepare('UPDATE sessions SET expires = ? WHERE sid = ?'),
      destroy: db.prepare('DELETE FROM sessions WHERE sid = ?'),
      cleanup: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
      // Sessions are stored as JSON; json_extract reads the userId inside.
      destroyForUser: db.prepare("DELETE FROM sessions WHERE json_extract(sess, '$.userId') = ?"),
    };

    this.cleanup();
    // unref() lets the process exit even though this timer exists.
    setInterval(() => this.cleanup(), CLEANUP_INTERVAL_MS).unref();
  }

  static expiryOf(sess) {
    const expires = sess && sess.cookie && sess.cookie.expires;
    return expires ? new Date(expires).getTime() : Date.now() + DEFAULT_LIFETIME_MS;
  }

  get(sid, callback = noop) {
    try {
      const row = this.statements.get.get(sid, Date.now());
      callback(null, row ? JSON.parse(row.sess) : null);
    } catch (err) {
      callback(err);
    }
  }

  set(sid, sess, callback = noop) {
    try {
      this.statements.set.run(sid, JSON.stringify(sess), SqliteSessionStore.expiryOf(sess));
      callback(null);
    } catch (err) {
      callback(err);
    }
  }

  touch(sid, sess, callback = noop) {
    try {
      this.statements.touch.run(SqliteSessionStore.expiryOf(sess), sid);
      callback(null);
    } catch (err) {
      callback(err);
    }
  }

  destroy(sid, callback = noop) {
    try {
      this.statements.destroy.run(sid);
      callback(null);
    } catch (err) {
      callback(err);
    }
  }

  /**
   * Ends every session belonging to one user, e.g. after a password change
   * (so a stolen session stops working) or when the account is deleted.
   */
  destroyUserSessions(userId) {
    this.statements.destroyForUser.run(userId);
  }

  cleanup() {
    try {
      this.statements.cleanup.run(Date.now());
    } catch (err) {
      console.error('Session cleanup failed:', err.message);
    }
  }
}

module.exports = SqliteSessionStore;
