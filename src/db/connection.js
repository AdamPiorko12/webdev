/**
 * Opens the SQLite database (creating the file if needed) and applies
 * database/schema.sql. Every other module imports this single shared
 * connection instead of opening its own.
 *
 * Uses node:sqlite, the SQLite driver built into Node.js (22.13+), so
 * there is nothing to compile or install. It is synchronous, which keeps
 * the code simple:
 *   db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
 * Always pass values as parameters (the ? placeholders), never by
 * building SQL strings, to prevent SQL injection.
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');

const SCHEMA_PATH = path.join(config.projectRoot, 'database', 'schema.sql');

// Make sure the folder for the database file exists (e.g. data/).
fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const db = new DatabaseSync(config.dbPath);

// SQLite turns foreign key checks off by default; they must be enabled
// on every connection for ON DELETE CASCADE to work.
db.exec('PRAGMA foreign_keys = ON;');
// Write-ahead logging: better behaviour when reads and writes overlap.
db.exec('PRAGMA journal_mode = WAL;');

// Create any missing tables. Safe to run on every start.
db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));

module.exports = db;
