/**
 * Rebuilds the database from a dump made by npm run db:dump.
 *
 *   npm run db:restore                       reads database/dump.sql
 *   npm run db:restore -- backups/today.sql  reads another dump
 *
 * For safety it only restores into an EMPTY database (no users), so it
 * can never overwrite real data. To start from a clean database: stop
 * the server, delete data/recipeshelf.db, then run this command.
 */
const fs = require('fs');
const path = require('path');

function isEmpty(db) {
  return db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0;
}

/** Runs the dump's SQL on `db`. Throws if the database already has users. */
function restoreDatabase(db, sql) {
  if (!isEmpty(db)) {
    throw new Error(
      'The database already has data, so nothing was restored. Stop the server, delete data/recipeshelf.db, then run npm run db:restore again.'
    );
  }
  db.exec(sql); // the dump wraps everything in one transaction
}

// Run from the command line: npm run db:restore [-- <file>]
if (require.main === module) {
  const source = path.resolve(process.argv[2] || path.join(__dirname, 'dump.sql'));
  if (!fs.existsSync(source)) {
    console.error(`Dump file not found: ${source}`);
    process.exit(1);
  }
  const db = require('../src/db/connection');
  try {
    restoreDatabase(db, fs.readFileSync(source, 'utf8'));
    const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
    const recipes = db.prepare('SELECT COUNT(*) AS n FROM saved_recipes').get().n;
    console.log(`Restored ${users} users and ${recipes} saved recipes from ${source}`);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

module.exports = { restoreDatabase };
