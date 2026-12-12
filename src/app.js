/**
 * Builds and configures the Express application.
 * Kept separate from server.js so the app can be started (server.js)
 * or tested without opening a network port.
 */
const path = require('path');
const express = require('express');
const session = require('express-session');
const config = require('./config');
const db = require('./db/connection');
const SqliteSessionStore = require('./db/session-store');
const { loadUser } = require('./middleware/auth');
const { securityHeaders, apiLimiter, requireSameOrigin, requireJsonBody } = require('./middleware/security');
const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const profileRouter = require('./routes/profile');
const recipesRouter = require('./routes/recipes');
const cookbookRouter = require('./routes/cookbook');
const pagesRouter = require('./routes/pages');

const app = express();
const PUBLIC_DIR = path.join(config.projectRoot, 'public');

// When deployed behind a proxy (most hosts), trust it so secure cookies work.
if (config.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers on every response (Content Security Policy and others).
app.use(securityHeaders);

// Every API request: overall rate limit, must come from our own pages
// when it changes data, and must send JSON (see middleware/security.js).
app.use('/api', apiLimiter, requireSameOrigin, requireJsonBody);

// Parse JSON request bodies. The size limit stops oversized payloads.
app.use(express.json({ limit: '10kb' }));

// Static frontend (public area). `extensions` lets /about serve about.html.
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// Login sessions, stored in SQLite so they survive restarts.
app.use(
  session({
    name: config.sessionCookieName,
    secret: config.sessionSecret,
    store: new SqliteSessionStore(db),
    resave: false, // don't rewrite unchanged sessions
    saveUninitialized: false, // no session (or cookie) until someone logs in
    rolling: true, // each request extends the 7-day expiry
    cookie: {
      httpOnly: true, // page JavaScript cannot read the cookie
      sameSite: 'lax', // not sent on cross-site POSTs (CSRF protection)
      secure: config.isProduction, // HTTPS only in production
      maxAge: config.sessionMaxAgeMs,
    },
  })
);

// Puts the logged-in user (or null) on req.user for every route below.
app.use(loadUser);

// ---- Private pages (login required) ----
app.use(pagesRouter);

// ---- API routes ----
// API answers can contain personal data, so browsers must not cache them.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/recipes', recipesRouter); // public: no login needed
app.use('/api/cookbook', cookbookRouter); // private: login required

// Unknown API route: answer in JSON, because the frontend expects JSON.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Unknown page: send the friendly 404 page.
app.use((req, res) => {
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

// Central error handler (Express recognises it by its 4 arguments).
// Log the details on the server, send only a generic message to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500 && !err.isPublic) {
    console.error(err); // full details for unexpected server errors
  } else {
    console.warn(`${status} ${req.method} ${req.originalUrl}: ${err.message}`);
  }
  let message = 'Something went wrong. Please try again.';
  if (err.isPublic) message = err.message; // HttpError: written to be shown to users
  else if (err.type === 'entity.parse.failed') message = 'The request body is not valid JSON.';
  else if (status === 413) message = 'Request body is too large.';
  else if (status < 500) message = 'Bad request.';
  if (req.path.startsWith('/api')) {
    res.status(status).json({ error: message });
  } else {
    res.status(status).type('text').send(message);
  }
});

module.exports = app;
