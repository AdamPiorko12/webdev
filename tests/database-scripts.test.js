/**
 * Tests for the database scripts: seed (population), dump and restore.
 * Each test uses throwaway in-memory databases; data/ is never touched.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { seedDemoData, DEMO_USERS } = require('../database/seed');
const { dumpDatabase, sqlValue } = require('../database/dump');
const { restoreDatabase } = require('../database/restore');
const { verifyPassword } = require('../src/utils/passwords');

const SCHEMA = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');

/** A fresh in-memory database with the RecipeShelf schema. */
function emptyDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

describe('seed (population script)', () => {
  it('adds the demo accounts with hashed passwords and their cookbooks', async () => {
    const db = emptyDatabase();
    await seedDemoData(db);

    assert.equal(count(db, 'users'), DEMO_USERS.length);
    const expectedRecipes = DEMO_USERS.reduce((sum, user) => sum + user.cookbook.length, 0);
    assert.equal(count(db, 'saved_recipes'), expectedRecipes);

    const demo = db.prepare('SELECT password_hash FROM users WHERE username = ?').get('demo');
    assert.ok(await verifyPassword('Demo1234', demo.password_hash), 'demo password works');
    assert.ok(!demo.password_hash.includes('Demo1234'), 'password is not stored in plain text');
  });

  it('is safe to run twice, and --reset recreates only the demo accounts', async () => {
    const db = emptyDatabase();
    db.prepare("INSERT INTO users (username, email, password_hash) VALUES ('real', 'real@example.com', 'x')").run();
    await seedDemoData(db);
    const report = await seedDemoData(db);
    assert.ok(report.every((line) => line.startsWith('skipped')));
    assert.equal(count(db, 'users'), DEMO_USERS.length + 1);

    await seedDemoData(db, { reset: true });
    assert.equal(count(db, 'users'), DEMO_USERS.length + 1, 'the real user is untouched');
  });
});

describe('dump and restore', () => {
  it('writes SQL literals safely', () => {
    assert.equal(sqlValue(null), 'NULL');
    assert.equal(sqlValue(5), '5');
    assert.equal(sqlValue("O'Brien"), "'O''Brien'");
  });

  it('round-trips every row exactly, without login sessions', async () => {
    const original = emptyDatabase();
    await seedDemoData(original);
    original.prepare("INSERT INTO sessions (sid, sess, expires) VALUES ('abc', '{}', 9999999999999)").run();
    original.prepare("UPDATE saved_recipes SET notes = 'It''s great; DROP TABLE users; --' WHERE id = 1").run();

    const sql = dumpDatabase(original);
    assert.ok(!sql.includes('INSERT INTO sessions'), 'sessions are not exported');

    const copy = emptyDatabase();
    restoreDatabase(copy, sql);
    for (const table of ['users', 'saved_recipes', 'tags', 'saved_recipe_tags']) {
      const all = (db) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all().map((row) => ({ ...row }));
      assert.deepEqual(all(copy), all(original), table);
    }
    assert.equal(copy.prepare('SELECT notes FROM saved_recipes WHERE id = 1').get().notes, "It's great; DROP TABLE users; --");
  });

  it('refuses to restore over existing data', async () => {
    const db = emptyDatabase();
    await seedDemoData(db);
    assert.throws(() => restoreDatabase(db, dumpDatabase(db)), /already has data/);
  });

  it('the committed database/dump.sql restores into an empty database', () => {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'dump.sql'), 'utf8');
    const db = emptyDatabase();
    restoreDatabase(db, sql);
    assert.ok(count(db, 'users') >= 2);
    assert.ok(count(db, 'saved_recipes') >= 7);
  });
});
