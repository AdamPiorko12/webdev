RecipeShelf
===========

A recipe discovery platform with a personal cookbook.
Public visitors browse and search recipes from TheMealDB.
Registered users save recipes with notes, ratings, cooking status and tags.

Stack: Node.js, Express, SQLite (built into Node.js, no native build needed), HTML, CSS, vanilla JavaScript.

Current status: Stage 5 of 8 (advanced search and filtering). See "Development stages" below.


Requirements
------------
- Node.js 22.13 or newer (check with: node -v)
- npm (installed with Node.js)


Installation
------------
1. Open a terminal in the project folder.
2. Install dependencies:
       npm install
3. Create your local configuration file by copying the example:
       macOS/Linux:        cp .env.example .env
       Windows (PowerShell): Copy-Item .env.example .env
4. (Optional) Create the database and check the tables:
       npm run db:init
   The server also creates the database automatically on first start.


Running
-------
    npm start        Start the server
    npm run dev      Start and restart automatically when files change

Then open http://localhost:3000 in a browser.
Stop the server with Ctrl+C.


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
src/routes/            API route handlers and private page routes
src/utils/             Validation (accounts and cookbook), session helpers, HttpError
database/schema.sql    Database creation script (all tables)
database/init-db.js    Creates the database and lists its tables
data/                  SQLite database file lives here (git-ignored)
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
6. Security and responsive polish
7. Testing and code quality
8. Final integration and submission
