/**
 * Prints what is in the database as tables in the terminal.
 * Useful in the demo video to show the effect of each operation
 * (register, save, edit, delete) on the database.
 *
 *   npm run db:show
 *
 * Password hashes are shortened and session contents are not shown.
 */
const db = require('../src/db/connection');

const shorten = (text, length) => {
  if (text === null || text === undefined) return '';
  const value = String(text);
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
};

const users = db
  .prepare('SELECT id, username, email, display_name, password_hash, created_at FROM users ORDER BY id')
  .all()
  .map((u) => ({
    id: u.id,
    username: u.username,
    email: u.email,
    display_name: u.display_name || '',
    password_hash: shorten(u.password_hash, 16), // bcrypt hash, never the password
    created_at: u.created_at,
  }));

const savedRecipes = db
  .prepare(
    `SELECT sr.id, u.username AS owner, sr.meal_id, sr.meal_name, sr.status, sr.rating,
            (SELECT GROUP_CONCAT(t.name, ', ') FROM saved_recipe_tags srt
             JOIN tags t ON t.id = srt.tag_id WHERE srt.saved_recipe_id = sr.id) AS tags,
            sr.notes, sr.updated_at
     FROM saved_recipes sr JOIN users u ON u.id = sr.user_id
     ORDER BY sr.user_id, sr.id`
  )
  .all()
  .map((r) => ({
    id: r.id,
    owner: r.owner,
    meal_id: r.meal_id,
    recipe: shorten(r.meal_name, 28),
    status: r.status,
    rating: r.rating ?? '',
    tags: r.tags || '',
    notes: shorten(r.notes, 30),
    updated_at: r.updated_at,
  }));

const sessions = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires > ?').get(Date.now()).n;

console.log(`\nusers (${users.length})`);
if (users.length) console.table(users);
console.log(`\nsaved_recipes (${savedRecipes.length})`);
if (savedRecipes.length) console.table(savedRecipes);
console.log(`\nactive login sessions: ${sessions}\n`);

db.close();
