/**
 * An error with an HTTP status and a message that is safe to show users.
 * Throw it from routes or services, e.g.
 *   throw new HttpError(404, 'Recipe not found.');
 * The central error handler in src/app.js sends `message` to the client
 * because `isPublic` is true. Any other error gets a generic message.
 */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.isPublic = true;
  }
}

module.exports = HttpError;
