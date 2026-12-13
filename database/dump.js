/**
 * Exports the database as a single SQL file that can rebuild it:
 * the schema plus an INSERT statement for every row.
 *
 *   npm run db:dump                       writes database/dump.sql
 *   npm run db:dump -- backups/today.sql  writes somewhere else
 *
 * Login sessions are left out: they are temporary and would let anyone
 * with the file reuse a logged-in session. Password hashes are included
 * (needed to log in again), but never plain-text passwords.
 */
const fs = require('fs');
const path = require('path');

const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
// Parents before children, so foreign keys are satisfied when restoring.
const TABLES = ['users', 'saved_recipes', 'tags', 'saved_recipe_tags'];

/** Writes a JavaScript value as an SQL literal: 'text', 42 or NULL. */
function sqlValue(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`; // '' is how SQL writes a quote inside text
}

/** Returns the whole database as SQL text. */
function dumpDatabase(db) {
  const lines = [
    '-- RecipeShelf database dump',
    `-- Created ${new Date().toISOString()} by npm run db:dump`,
    '-- Restore into an empty database with: npm run db:restore',
    '',
    'PRAGMA foreign_keys = ON;',
    'BEGIN TRANSACTION;',
    '',
    '-- ---------- Schema ----------',
    fs.readFileSync(SCHEMA_PATH, 'utf8').trim(),
    '',
    '-- ---------- Data ----------',
  ];

  for (const table of TABLES) {
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
    lines.push('', `-- ${table}: ${rows.length} row${rows.length === 1 ? '' : 's'}`);
    for (const row of rows) {
      const columns = Object.keys(row);
      const values = columns.map((column) => sqlValue(row[column]));
      lines.push(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${values.join(', ')});`);
    }
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}

// Run from the command line: npm run db:dump [-- <file>]
if (require.main === module) {
  const db = require('../src/db/connection');
  const target = path.resolve(process.argv[2] || path.join(__dirname, 'dump.sql'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, dumpDatabase(db));
  const counts = TABLES.map((t) => `${t}: ${db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n}`).join(', ');
  console.log(`Database exported to ${target}\n${counts}`);
  db.close();
}

module.exports = { dumpDatabase, sqlValue };
