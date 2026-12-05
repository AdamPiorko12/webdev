/**
 * Creates the SQLite database file and all tables, then lists them.
 * Usage: npm run db:init
 *
 * The server also applies the schema on start, so this script is mainly
 * for setting up a fresh machine and for checking the schema by hand.
 */
const config = require('../src/config');
const db = require('../src/db/connection');

const tables = db
  .prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  )
  .all()
  .map((row) => row.name);

console.log(`Database ready at: ${config.dbPath}`);
console.log(`Tables (${tables.length}): ${tables.join(', ')}`);

db.close();
