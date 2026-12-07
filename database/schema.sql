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
