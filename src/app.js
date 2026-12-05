/**
 * Builds and configures the Express application.
 * Kept separate from server.js so the app can be started (server.js)
 * or tested without opening a network port.
 */
const path = require('path');
const express = require('express');
const config = require('./config');
const healthRouter = require('./routes/health');

const app = express();
const PUBLIC_DIR = path.join(config.projectRoot, 'public');

// Parse JSON request bodies (used by forms from Stage 2 onwards).
// The size limit stops oversized payloads.
app.use(express.json({ limit: '10kb' }));

// Static frontend. `extensions` lets /about serve public/about.html.
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// ---- API routes ----
app.use('/api/health', healthRouter);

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
  if (status >= 500) {
    console.error(err); // full details for real server errors
  } else {
    console.warn(`${status} ${req.method} ${req.originalUrl}: ${err.message}`);
  }
  let message = 'Something went wrong. Please try again.';
  if (status === 413) message = 'Request body is too large.';
  else if (status < 500) message = 'Bad request.';
  if (req.path.startsWith('/api')) {
    res.status(status).json({ error: message });
  } else {
    res.status(status).type('text').send(message);
  }
});

module.exports = app;
