RecipeShelf
===========

A recipe discovery platform with a personal cookbook.
Public visitors browse and search recipes from TheMealDB.
Registered users save recipes with notes, ratings, cooking status and tags.

Stack: Node.js, Express, SQLite (built into Node.js, no native build needed), HTML, CSS, vanilla JavaScript.

Current status: Stage 7 of 8 (testing and code quality). See "Development stages" below.


Requirements
------------
- Node.js 22.13 or newer (check with: node -v)
- npm (installed with Node.js)


Installation (on a new computer)
--------------------------------
1. Install Node.js 22.13 or newer from https://nodejs.org (the LTS
   version is fine). Check it with:  node -v
2. Get the project, either by unzipping it or with:
       git clone <repository URL>
3. Open a terminal in the project folder (the one with package.json).
4. Install dependencies (this creates node_modules; nothing to compile):
       npm install
5. Create your local configuration file by copying the example:
       macOS/Linux:          cp .env.example .env
       Windows (PowerShell): Copy-Item .env.example .env
6. Put a real secret in .env. Generate one with:
       node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   and paste it as the value of SESSION_SECRET.
7. (Optional) Create the database and check the tables:
       npm run db:init
   The server also creates the database automatically on first start.
8. (Optional) Run the automated tests:
       npm test


Running
-------
    npm start        Start the server
    npm run dev      Start and restart automatically when files change
    npm test         Run the automated tests
    npm run db:init  Create the database (if needed) and list its tables

Then open http://localhost:3000 in a browser.
Stop the server with Ctrl+C.


Troubleshooting
    "Port 3000 is already in use"   Set PORT=3001 in .env, or stop the
                                    other program using port 3000.
    "Too many attempts"             A rate limit was reached. Wait, or
                                    restart the server to reset limits.
    Recipes do not load             TheMealDB may be unreachable. The
                                    page shows an error with Try again;
                                    your saved cookbook still works.
    ExperimentalWarning: SQLite     Shown by some Node.js versions about
                                    the built-in SQLite module. Harmless.


Configuration (.env)
--------------------
PORT        Port for the web server (default 3000)
NODE_ENV    development or production
DB_PATH     SQLite database file, relative to the project root
            (default data/recipeshelf.db)
SESSION_SECRET
            Long random string that signs login cookies. Generate one with:
              node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
            Required in production. If it is missing in development, a
            temporary secret is used and everyone is logged out on restart.
MEALDB_API_KEY
            TheMealDB API key (default 1, the free test key for
            development and educational use).
MEALDB_BASE_URL
            Optional. Defaults to https://www.themealdb.com/api/json/v1

.env is git-ignored. Never commit real secrets.


Project structure
-----------------
server.js              Starts the HTTP server
src/app.js             Express app: middleware, routes, 404 and error handling
src/config.js          Reads configuration from environment variables
src/db/connection.js   Opens SQLite and applies the schema
src/db/session-store.js  Saves login sessions in SQLite
src/models/            SQL queries per area (user-model.js, cookbook-model.js)
src/services/mealdb.js All requests to TheMealDB, with timeout, caching and error handling
src/middleware/auth.js Loads the logged-in user; protects private routes
src/middleware/security.js  Security headers, rate limits, same-origin check
src/routes/            API route handlers and private page routes
src/utils/             Validation (accounts and cookbook), password hashing,
                       session helpers, HttpError
database/schema.sql    Database creation script (all tables)
database/init-db.js    Creates the database and lists its tables
data/                  SQLite database file lives here (git-ignored)
tests/                 Automated tests (npm test); tests/support/ holds a
                       fake TheMealDB and a helper that starts the app
                       with a temporary database
public/                Public area: HTML pages, css/, js/, img/
private/               Private pages, only sent to logged-in users


API endpoints
-------------
GET    /api/health            Server and database status

Authentication (public)
POST   /api/auth/register     Create account and log in
POST   /api/auth/login        Log in with username or email
POST   /api/auth/logout       Log out
GET    /api/auth/me           Current user, or { "user": null }

Profile (login required, otherwise 401)
GET    /api/profile           View my profile
PUT    /api/profile           Edit email, display name, bio
PUT    /api/profile/password  Change password
DELETE /api/profile           Delete my account (password required)

Recipes (public, data from TheMealDB)
GET    /api/recipes/options   Category and cuisine names for the filter menus
GET    /api/recipes/search    Any combination of these parameters:
         q=pasta&type=name               recipe name
         q=chicken,garlic&type=ingredient  1 to 3 ingredients (all must match)
         category=Seafood                one category
         cuisine=Italian                 one cuisine
         sort=relevance | name-asc | name-desc
GET    /api/recipes/random    One random recipe
GET    /api/recipes/:id       Full recipe: ingredients, steps, links
Errors: 400 invalid input, 404 recipe not found,
        502 TheMealDB unavailable, 504 TheMealDB timed out (8 s)

Personal cookbook (login required, otherwise 401)
GET    /api/cookbook                 List my saved recipes. Optional filters:
         q= (name or notes)  status=  rating=1..5 (at least) | none
         tag=  category=  area=  sort=updated | added | name-asc |
         name-desc | rating-desc | rating-asc
GET    /api/cookbook/facets          Status counts, categories, cuisines and
                                     tags in my cookbook (for filter menus)
GET    /api/cookbook/tags            My tags with recipe counts
GET    /api/cookbook/meal/:mealId    Is this TheMealDB recipe saved?
POST   /api/cookbook                 Save { mealId, status? }
GET    /api/cookbook/:id             One saved recipe
PATCH  /api/cookbook/:id             Edit { notes, rating, status, tags }
DELETE /api/cookbook/:id             Remove from my cookbook
A saved recipe that belongs to another user answers 404.
Status values: want_to_cook, tried, favourite. Rating: 1 to 5 or null.

Pages
/                      Public: recipe search and filters
                       (?q=&type=&category=&cuisine=&sort=)
/recipe?id=52772       Public: recipe details
/login, /register      Public
/profile               Private: redirects to /login when logged out
/cookbook              Private: my saved recipes, with search, filters
                       and sorting (?status=&rating=&tag=&category=&area=&sort=)
/cookbook/recipe?id=1  Private: edit notes, rating, status, tags; remove


Security
--------
Passwords   Hashed with bcrypt (cost 12); never stored or sent in plain text.
            At least 8 characters with a letter and a number.
Sessions    Stored in SQLite. Cookie is HttpOnly (JavaScript cannot read it),
            SameSite=Lax, and Secure (HTTPS only) in production. The session
            id is replaced at login and after a password change. Changing the
            password or deleting the account logs out every other device.
SQL         Every query uses ? parameters. The only SQL built at runtime is
            the cookbook filter, made from fixed pieces; the sort order comes
            from a fixed list.
XSS         Pages build content with textContent, never innerHTML. A strict
            Content Security Policy allows only our own scripts and styles
            (no inline code) and images from TheMealDB.
CSRF        Requests that change data must come from our own pages (Origin
            check) and must be JSON; plus the SameSite=Lax cookie.
Rate limits Login/registration: 10 failed attempts per 15 minutes per address.
            Password change/account deletion: 10 failures per 15 minutes.
            Recipe search: 60 per minute. All API routes: 600 per 15 minutes.
            Limits are kept in memory, so they reset when the server restarts.
Headers     helmet: Content-Security-Policy, X-Content-Type-Options,
            X-Frame-Options, Referrer-Policy; X-Powered-By removed.
            In production also Strict-Transport-Security.
Access      Every cookbook and profile query includes the logged-in user's id.
            Another user's saved recipe answers 404. Private pages are served
            from private/ only after a login check and are never cached.
Errors      Users see short, safe messages. Stack traces and file paths are
            only written to the server log.
Secrets     SESSION_SECRET comes from .env (git-ignored). In production the
            app will not start without a real secret.

Testing
-------
npm test runs 54 automated tests with Node's built-in test runner (no extra
packages). They use a temporary database and a fake TheMealDB, so they run
offline and never touch data/recipeshelf.db.
  tests/validation.test.js  Input validation rules (unit tests)
  tests/auth.test.js        Register, login, sessions, profile, delete account
  tests/recipes.test.js     Search, combined filters, sorting, recipe details
  tests/cookbook.test.js    Cookbook create/read/update/delete, filters,
                            and that users cannot reach each other's data
  tests/security.test.js    Headers, CSRF, JSON-only bodies, SQL injection,
                            error responses and login rate limiting

How search filters work with TheMealDB
--------------------------------------
TheMealDB's free API filters by only one thing per request (one
ingredient, one category or one cuisine). RecipeShelf sends one request
per filter and keeps only the recipes found in every result, so filters
can be combined. Notes:
- Multi-ingredient search uses one request per ingredient (maximum 3).
- Newer TheMealDB recipes are filed under a country ("Brazil") rather
  than a cuisine ("Brazilian"), so a cuisine filter requests both.
- TheMealDB lists every country's cuisine, including some with no
  recipes yet; those show "No recipes found".
- Filter results from TheMealDB contain only name, photo and id, so
  ingredient-only results may show no category.

Development stages
------------------
1. Project foundation (complete)
2. Authentication (complete)
3. TheMealDB integration (complete)
4. Personal cookbook CRUD (complete)
5. Advanced search and filtering (complete)
6. Security and responsive polish (complete)
7. Testing and code quality (complete)
8. Final integration and submission
