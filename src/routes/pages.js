/**
 * Private HTML pages.
 * These files live in private/ (not public/), so express.static can
 * never serve them. Each one is only sent after requireAuthPage has
 * confirmed the visitor is logged in; otherwise they go to /login.
 */
const path = require('path');
const express = require('express');
const config = require('../config');
const { requireAuthPage } = require('../middleware/auth');

const router = express.Router();
const PRIVATE_DIR = path.join(config.projectRoot, 'private');

// Private pages must not be cached, otherwise the browser's Back button
// could show them again after logging out.
function sendPrivatePage(fileName) {
  return (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(PRIVATE_DIR, fileName));
  };
}

router.get('/profile', requireAuthPage, sendPrivatePage('profile.html'));
router.get('/cookbook', requireAuthPage, sendPrivatePage('cookbook.html'));
router.get('/cookbook/recipe', requireAuthPage, sendPrivatePage('saved-recipe.html'));

module.exports = router;
