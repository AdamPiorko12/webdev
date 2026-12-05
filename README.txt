RecipeShelf
===========

A recipe discovery platform with a personal cookbook.
Public visitors browse and search recipes from TheMealDB.
Registered users save recipes with notes, ratings, cooking status and tags.

Stack: Node.js, Express, SQLite (built into Node.js, no native build needed), HTML, CSS, vanilla JavaScript.

Current status: Stage 1 of 8 (project foundation). See "Development stages" below.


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

.env is git-ignored. Never commit real secrets.


Project structure
-----------------
server.js              Starts the HTTP server
src/app.js             Express app: middleware, routes, 404 and error handling
src/config.js          Reads configuration from environment variables
src/db/connection.js   Opens SQLite and applies the schema
src/routes/            API route handlers (currently /api/health)
database/schema.sql    Database creation script (all tables)
database/init-db.js    Creates the database and lists its tables
data/                  SQLite database file lives here (git-ignored)
public/                Frontend: HTML pages, css/, js/, img/


API endpoints
-------------
GET /api/health        Server and database status


Development stages
------------------
1. Project foundation (complete)
2. Authentication
3. TheMealDB integration
4. Personal cookbook CRUD
5. Advanced search and filtering
6. Security and responsive polish
7. Testing and code quality
8. Final integration and submission
