/**
 * Entry point: starts the HTTP server.
 * Run with `npm start` (or `npm run dev` to restart on file changes).
 */
const config = require('./src/config');
const app = require('./src/app');
const db = require('./src/db/connection');

const server = app.listen(config.port, () => {
  console.log(`RecipeShelf running at http://localhost:${config.port} (${config.env})`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use. Set a different PORT in .env.`);
  } else {
    console.error('Server failed to start:', err.message);
  }
  process.exit(1);
});

// Close the database cleanly on Ctrl+C or when the host stops the app,
// so no writes are lost.
function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
