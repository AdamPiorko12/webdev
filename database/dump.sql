-- RecipeShelf database dump
-- Created 2026-12-12T21:19:27.904Z by npm run db:dump
-- Restore into an empty database with: npm run db:restore

PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;

-- ---------- Schema ----------
-- =============================================================
-- RecipeShelf database schema (SQLite)
-- Safe to run repeatedly: every statement uses IF NOT EXISTS.
-- Applied automatically on server start and by `npm run db:init`.
--
-- Recipe content itself lives in TheMealDB. We only store a small
-- snapshot (id, name, image, category, area) so the cookbook can be
-- listed and filtered without calling the external API for every row.
-- =============================================================

-- Registered accounts (used from Stage 2).
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  email          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash  TEXT    NOT NULL,              -- never store plain passwords
  display_name   TEXT,
  bio            TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Login sessions (Stage 2). Stored in SQLite so users stay logged in
-- when the server restarts. Managed by src/db/session-store.js.
CREATE TABLE IF NOT EXISTS sessions (
  sid      TEXT    PRIMARY KEY,                 -- random session id from the cookie
  sess     TEXT    NOT NULL,                    -- session data as JSON
  expires  INTEGER NOT NULL                     -- expiry time in ms since 1970
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires);

-- A recipe saved to a user's personal cookbook (used from Stage 4).
CREATE TABLE IF NOT EXISTS saved_recipes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_id     TEXT    NOT NULL,                 -- TheMealDB "idMeal"
  meal_name   TEXT    NOT NULL,
  meal_thumb  TEXT,                             -- image URL from TheMealDB
  category    TEXT,
  area        TEXT,
  notes       TEXT,
  rating      INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  status      TEXT    NOT NULL DEFAULT 'want_to_cook'
              CHECK (status IN ('want_to_cook', 'tried', 'favourite')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, meal_id)                     -- a user saves a recipe once
);

CREATE INDEX IF NOT EXISTS idx_saved_recipes_user ON saved_recipes (user_id);

-- Personal tags, owned by one user (used from Stage 4).
CREATE TABLE IF NOT EXISTS tags (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name     TEXT    NOT NULL COLLATE NOCASE,
  UNIQUE (user_id, name)
);

-- Many-to-many link: which tags are on which saved recipe.
CREATE TABLE IF NOT EXISTS saved_recipe_tags (
  saved_recipe_id  INTEGER NOT NULL REFERENCES saved_recipes(id) ON DELETE CASCADE,
  tag_id           INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (saved_recipe_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_recipe_tags_tag ON saved_recipe_tags (tag_id);

-- ---------- Data ----------

-- users: 2 rows
INSERT INTO users (id, username, email, password_hash, display_name, bio, created_at, updated_at) VALUES (1, 'demo', 'demo@recipeshelf.test', '$2b$12$9xsESthX9zsgVhkF3.kyxuTHz80uOJ3db16PxAR.GC680ACdgHVV6', 'Demo Cook', 'Weeknight cook. Loves pasta and anything spicy.', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO users (id, username, email, password_hash, display_name, bio, created_at, updated_at) VALUES (2, 'alex', 'alex@recipeshelf.test', '$2b$12$3q9Ki93eZ9mmslw7m40mie56efllGxGPdu2iidhNO7/oCNNE3hDxy', 'Alex', NULL, '2026-12-12 21:19:27', '2026-12-12 21:19:27');

-- saved_recipes: 7 rows
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (1, 1, '52772', 'Teriyaki Chicken Casserole', 'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg', 'Chicken', 'Japanese', 'Family favourite. Double the sauce and serve with rice.', 5, 'favourite', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (2, 1, '52771', 'Spicy Arrabiata Penne', 'https://www.themealdb.com/images/media/meals/ustsqw1468250014.jpg', 'Vegetarian', 'Italian', 'Used half the chilli flakes, still plenty of heat.', 4, 'tried', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (3, 1, '52844', 'Lasagne', 'https://www.themealdb.com/images/media/meals/wtsvxx1511296896.jpg', 'Pasta', 'Italian', NULL, NULL, 'want_to_cook', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (4, 1, '52982', 'Spaghetti alla Carbonara', 'https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg', 'Pasta', 'Italian', 'No cream! Take the pan off the heat before adding the eggs.', 5, 'favourite', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (5, 1, '53483', 'Acaraje black-eyed pea fritters with shrimp filling', 'https://www.themealdb.com/images/media/meals/dxs5t71782678369.jpg', 'Seafood', 'Brazilian', 'Try for the next get-together.', NULL, 'want_to_cook', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (6, 2, '52795', 'Chicken Handi', 'https://www.themealdb.com/images/media/meals/wyxwsp1486979827.jpg', 'Chicken', 'Indian', 'Good, but needs more garlic.', 3, 'tried', '2026-12-12 21:19:27', '2026-12-12 21:19:27');
INSERT INTO saved_recipes (id, user_id, meal_id, meal_name, meal_thumb, category, area, notes, rating, status, created_at, updated_at) VALUES (7, 2, '52771', 'Spicy Arrabiata Penne', 'https://www.themealdb.com/images/media/meals/ustsqw1468250014.jpg', 'Vegetarian', 'Italian', NULL, 5, 'favourite', '2026-12-12 21:19:27', '2026-12-12 21:19:27');

-- tags: 9 rows
INSERT INTO tags (id, user_id, name) VALUES (1, 1, 'weeknight');
INSERT INTO tags (id, user_id, name) VALUES (2, 1, 'quick');
INSERT INTO tags (id, user_id, name) VALUES (3, 1, 'spicy');
INSERT INTO tags (id, user_id, name) VALUES (4, 1, 'vegetarian');
INSERT INTO tags (id, user_id, name) VALUES (5, 1, 'weekend');
INSERT INTO tags (id, user_id, name) VALUES (6, 1, 'family');
INSERT INTO tags (id, user_id, name) VALUES (8, 1, 'party');
INSERT INTO tags (id, user_id, name) VALUES (9, 2, 'spicy');
INSERT INTO tags (id, user_id, name) VALUES (10, 2, 'weeknight');

-- saved_recipe_tags: 10 rows
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (1, 1);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (1, 2);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (2, 3);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (2, 4);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (3, 5);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (3, 6);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (4, 2);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (5, 8);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (6, 9);
INSERT INTO saved_recipe_tags (saved_recipe_id, tag_id) VALUES (7, 10);

COMMIT;
