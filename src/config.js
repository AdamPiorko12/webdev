/**
 * Central configuration.
 * Reads values from environment variables (loaded from .env by dotenv)
 * and falls back to safe development defaults.
 */
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ quiet: true });

const PROJECT_ROOT = path.resolve(__dirname, '..');

const port = Number.parseInt(process.env.PORT, 10);
const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

// The session secret signs the login cookie. It must come from .env.
// In production the app refuses to start without a real one. In
// development a random secret is generated so the app still runs, but
// everyone is logged out whenever the server restarts.
const PLACEHOLDER_SECRET = 'replace-with-a-long-random-string'; // value in .env.example
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret || sessionSecret === PLACEHOLDER_SECRET) {
  if (isProduction) {
    throw new Error('SESSION_SECRET must be set in production. See .env.example.');
  }
  sessionSecret = crypto.randomBytes(32).toString('hex');
  console.warn('Warning: SESSION_SECRET is not set in .env. Using a temporary secret; sessions reset on restart.');
}

const config = {
  projectRoot: PROJECT_ROOT,
  env,
  isProduction,
  port: Number.isInteger(port) && port > 0 ? port : 3000,
  // Resolve relative DB paths from the project root so the app works
  // no matter which folder `npm start` is run from.
  dbPath: path.resolve(PROJECT_ROOT, process.env.DB_PATH || 'data/recipeshelf.db'),
  sessionSecret,
  sessionCookieName: 'recipeshelf.sid',
  sessionMaxAgeMs: 7 * 24 * 60 * 60 * 1000, // stay logged in for 7 days
  mealdb: {
    // "1" is TheMealDB's free test key, allowed for development and education.
    baseUrl: (process.env.MEALDB_BASE_URL || 'https://www.themealdb.com/api/json/v1').replace(/\/+$/, ''),
    apiKey: process.env.MEALDB_API_KEY || '1',
    timeoutMs: 8000, // give up on TheMealDB after 8 seconds
  },
};

module.exports = config;
