RecipeShelf
===========

A recipe discovery platform with a personal cookbook.
Public visitors browse and search recipes from TheMealDB.
Registered users save recipes with notes, ratings, cooking status and tags.

Stack: Node.js, Express, SQLite (built into Node.js, no native build needed), HTML, CSS, vanilla JavaScript.

Current status: complete (all 8 development stages).

GitHub repository: AdamPiorko12/webdev
                   https://github.com/AdamPiorko12/webdev
Authors:           Gracjan Bobko and Adam Piorkowski (pair project).
                   See "Development stages" below.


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
8. (Optional) Load the demo accounts and demo cookbook:
       npm run db:seed
   or rebuild the database from the included dump instead:
       npm run db:restore
9. (Optional) Run the automated tests:
       npm test


Running
-------
    npm start        Start the server
    npm run dev      Start and restart automatically when files change
    npm test         Run the automated tests
    npm run db:init  Create the database (if needed) and list its tables
    npm run db:seed  Add demo accounts and cookbook (see Demo accounts)
    npm run db:show  Print the users and saved recipes as tables
    npm run db:dump  Export the database to database/dump.sql
    npm run db:restore  Rebuild an empty database from database/dump.sql
    npm run package  Make recipeshelf-submission.zip (see Submission)

Demo accounts (after npm run db:seed or npm run db:restore)
    demo / Demo1234   5 saved recipes with notes, ratings, statuses, tags
    alex / Alex1234   2 saved recipes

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
database/seed.js       Population script: demo accounts and cookbook
database/dump.js       Exports the database as SQL (database/dump.sql)
database/restore.js    Rebuilds an empty database from a dump
database/show.js       Prints the database contents as tables
database/dump.sql      Database dump: schema plus the demo data
docs/                  Submission checklist and demo video script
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
npm test runs 60 automated tests with Node's built-in test runner (no extra
packages). They use a temporary database and a fake TheMealDB, so they run
offline and never touch data/recipeshelf.db.
  tests/validation.test.js  Input validation rules (unit tests)
  tests/auth.test.js        Register, login, sessions, profile, delete account
  tests/recipes.test.js     Search, combined filters, sorting, recipe details
  tests/cookbook.test.js    Cookbook create/read/update/delete, filters,
                            and that users cannot reach each other's data
  tests/security.test.js    Headers, CSRF, JSON-only bodies, SQL injection,
                            error responses and login rate limiting
  tests/database-scripts.test.js
                            Seed, dump and restore round trip

Database scripts
----------------
Creation     database/schema.sql creates every table. It runs automatically
             when the server starts, or with npm run db:init.
Population   npm run db:seed adds the demo accounts and their cookbooks.
             It only ever adds or (with -- --reset) replaces the demo
             accounts; other users are never touched.
Dump         npm run db:dump writes database/dump.sql: the schema plus an
             INSERT for every row. Login sessions are left out.
Restore      npm run db:restore rebuilds the database from the dump. It only
             runs on an empty database, so it cannot overwrite real data.
             To start again: stop the server, delete data/recipeshelf.db,
             run npm run db:restore.
Inspect      npm run db:show prints the users and saved recipes, e.g. to
             show the effect of saving or editing a recipe.

The database file is data/recipeshelf.db. It is created on first start,
is git-ignored, and keeps all data when the server restarts.


Deployment
----------
RecipeShelf runs anywhere Node.js 22.13+ runs (a VPS, Render, Railway, a
university server). It needs:
1. Environment variables (set them in the host's dashboard or in .env):
       NODE_ENV=production
       SESSION_SECRET=<long random string>   (the app will not start without it)
       PORT=<the port the host gives you>    (many hosts set this for you)
2. HTTPS. In production the login cookie is only sent over HTTPS and
   browsers are told to use HTTPS for a year. Put the app behind the
   host's HTTPS or a reverse proxy (e.g. nginx); the app already trusts
   one proxy so secure cookies work there.
3. A persistent disk for data/ (or set DB_PATH to a folder on one).
   Without it the database is lost whenever the host restarts the app.
4. Install and start:
       npm ci --omit=dev
       npm start
   On your own server, a process manager (e.g. pm2 or a systemd service)
   restarts the app if it stops.
5. Health check: GET /api/health answers {"status":"ok"} when the server
   and database are working.
6. Backups: npm run db:dump -- backups/<date>.sql

Note: rate limits are kept in memory, per server process. That is fine
for one server; several servers would each keep their own limits.


Submission
----------
npm run package creates recipeshelf-submission.zip from the latest commit.
The ZIP contains one application folder, recipeshelf/, with all source
code, README.txt, database/schema.sql, the population and dump scripts and
database/dump.sql. It never contains node_modules, .env or the local
database file (git does not track them). Commit first, then run it.

The full checklist is in docs/submission-checklist.txt, and the demo video
plan is in docs/demo-script.txt.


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
Stage  Owner             Commit   Work
1      Gracjan Bobko     8b5b748  Project foundation: server, schema, layout
2      Adam Piorkowski   1a245b6  Authentication: accounts, sessions, profile
3      Gracjan Bobko     a89fef8  TheMealDB integration: search, recipe pages
4      Adam Piorkowski   4709d9a  Personal cookbook: save, edit, delete
5      Gracjan Bobko     3e02b62  Advanced search and cookbook filters
6      Adam Piorkowski   df1b33a  Security and responsive polish
7      Gracjan Bobko     28e46e1  Automated tests and code quality
8      Adam Piorkowski   (final)  Database scripts, deployment, submission
