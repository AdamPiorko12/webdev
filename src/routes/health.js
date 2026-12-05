/**
 * GET /api/health
 * Confirms that the server is running and the database answers a query.
 * The frontend calls this asynchronously (see public/js/main.js).
 * Responses never include file paths, stack traces or other internals.
 */
const express = require('express');
const db = require('../db/connection');

const router = express.Router();

router.get('/', (req, res) => {
  try {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok', database: 'ok', time: new Date().toISOString() });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

module.exports = router;
