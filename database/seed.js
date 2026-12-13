/**
 * Fills the database with demo accounts and a demo cookbook, so the app
 * can be shown and marked without typing everything in by hand.
 *
 *   npm run db:seed            add the demo data (skips accounts that exist)
 *   npm run db:seed -- --reset delete the demo accounts first, then add them again
 *
 * Only the demo accounts below are ever changed or deleted. The recipe
 * details are real TheMealDB recipes (checked against the API), stored
 * the same way the app stores them, so the seed works offline.
 */
const { hashPassword } = require('../src/utils/passwords');

const RECIPES = {
  teriyaki: { mealId: '52772', name: 'Teriyaki Chicken Casserole', category: 'Chicken', area: 'Japanese', thumb: 'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg' },
  arrabiata: { mealId: '52771', name: 'Spicy Arrabiata Penne', category: 'Vegetarian', area: 'Italian', thumb: 'https://www.themealdb.com/images/media/meals/ustsqw1468250014.jpg' },
  lasagne: { mealId: '52844', name: 'Lasagne', category: 'Pasta', area: 'Italian', thumb: 'https://www.themealdb.com/images/media/meals/wtsvxx1511296896.jpg' },
  carbonara: { mealId: '52982', name: 'Spaghetti alla Carbonara', category: 'Pasta', area: 'Italian', thumb: 'https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg' },
  handi: { mealId: '52795', name: 'Chicken Handi', category: 'Chicken', area: 'Indian', thumb: 'https://www.themealdb.com/images/media/meals/wyxwsp1486979827.jpg' },
  acaraje: { mealId: '53483', name: 'Acaraje black-eyed pea fritters with shrimp filling', category: 'Seafood', area: 'Brazilian', thumb: 'https://www.themealdb.com/images/media/meals/dxs5t71782678369.jpg' },
};

/** Demo accounts. Passwords follow the app's own rules (8+ characters, letter and number). */
const DEMO_USERS = [
  {
    username: 'demo',
    email: 'demo@recipeshelf.test',
    password: 'Demo1234',
    displayName: 'Demo Cook',
    bio: 'Weeknight cook. Loves pasta and anything spicy.',
    cookbook: [
      { ...RECIPES.teriyaki, status: 'favourite', rating: 5, tags: ['weeknight', 'quick'], notes: 'Family favourite. Double the sauce and serve with rice.' },
      { ...RECIPES.arrabiata, status: 'tried', rating: 4, tags: ['spicy', 'vegetarian'], notes: 'Used half the chilli flakes, still plenty of heat.' },
      { ...RECIPES.lasagne, status: 'want_to_cook', rating: null, tags: ['weekend', 'family'], notes: '' },
      { ...RECIPES.carbonara, status: 'favourite', rating: 5, tags: ['quick'], notes: 'No cream! Take the pan off the heat before adding the eggs.' },
      { ...RECIPES.acaraje, status: 'want_to_cook', rating: null, tags: ['party'], notes: 'Try for the next get-together.' },
    ],
  },
  {
    username: 'alex',
    email: 'alex@recipeshelf.test',
    password: 'Alex1234',
    displayName: 'Alex',
    bio: '',
    cookbook: [
      { ...RECIPES.handi, status: 'tried', rating: 3, tags: ['spicy'], notes: 'Good, but needs more garlic.' },
      { ...RECIPES.arrabiata, status: 'favourite', rating: 5, tags: ['weeknight'], notes: '' },
    ],
  },
];

/**
 * Adds the demo data to `db` (an open node:sqlite database with the
 * schema applied). Returns a list of what happened, one line per user.
 */
async function seedDemoData(db, { reset = false } = {}) {
  const findUser = db.prepare('SELECT id FROM users WHERE username = ?');
  const deleteUser = db.prepare('DELETE FROM users WHERE username = ?');
  const insertUser = db.prepare(
    'INSERT INTO users (username, email, password_hash, display_name, bio) VALUES (?, ?, ?, ?, ?)'
  );
  const insertRecipe = db.prepare(
    `INSERT INTO saved_recipes (user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertTag = db.prepare('INSERT INTO tags (user_id, name) VALUES (?, ?) ON CONFLICT DO NOTHING');
  const findTag = db.prepare('SELECT id FROM tags WHERE user_id = ? AND name = ?');
  const linkTag = db.prepare('INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (?, ?)');

  // Hash passwords first: hashing is slow and cannot run inside the transaction.
  const hashes = await Promise.all(DEMO_USERS.map((user) => hashPassword(user.password)));
  const report = [];

  db.exec('BEGIN');
  try {
    DEMO_USERS.forEach((user, index) => {
      if (reset) deleteUser.run(user.username); // cascades to their cookbook and tags
      if (findUser.get(user.username)) {
        report.push(`skipped "${user.username}" (already exists; use --reset to recreate)`);
        return;
      }

      const userId = Number(
        insertUser.run(user.username, user.email, hashes[index], user.displayName, user.bio || null).lastInsertRowid
      );
      for (const recipe of user.cookbook) {
        const savedId = Number(
          insertRecipe.run(
            userId,
            recipe.mealId,
            recipe.name,
            recipe.thumb,
            recipe.category,
            recipe.area,
            recipe.notes || null,
            recipe.rating,
            recipe.status
          ).lastInsertRowid
        );
        for (const tag of recipe.tags) {
          insertTag.run(userId, tag);
          linkTag.run(savedId, findTag.get(userId, tag).id);
        }
      }
      report.push(`added "${user.username}" with ${user.cookbook.length} saved recipes`);
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return report;
}

// Run from the command line: npm run db:seed [-- --reset]
if (require.main === module) {
  const db = require('../src/db/connection');
  const reset = process.argv.includes('--reset');
  seedDemoData(db, { reset })
    .then((report) => {
      report.forEach((line) => console.log(line));
      console.log('\nDemo logins:');
      DEMO_USERS.forEach((user) => console.log(`  ${user.username} / ${user.password}`));
      db.close();
    })
    .catch((err) => {
      console.error('Seeding failed:', err.message);
      process.exitCode = 1;
    });
}

module.exports = { seedDemoData, DEMO_USERS };
