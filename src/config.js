/**
 * Central configuration.
 * Reads values from environment variables (loaded from .env by dotenv)
 * and falls back to safe development defaults.
 */
const path = require('path');
require('dotenv').config({ quiet: true });

const PROJECT_ROOT = path.resolve(__dirname, '..');

const port = Number.parseInt(process.env.PORT, 10);

const config = {
  projectRoot: PROJECT_ROOT,
  env: process.env.NODE_ENV || 'development',
  port: Number.isInteger(port) && port > 0 ? port : 3000,
  // Resolve relative DB paths from the project root so the app works
  // no matter which folder `npm start` is run from.
  dbPath: path.resolve(PROJECT_ROOT, process.env.DB_PATH || 'data/recipeshelf.db'),
};

config.isProduction = config.env === 'production';

module.exports = config;
