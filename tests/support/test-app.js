/**
 * Starts RecipeShelf for one test file: a fresh temporary SQLite database,
 * the fake TheMealDB, and the app on a free port. Node's test runner runs
 * each test file in its own process, so every file starts from empty.
 *
 * Usage in a test file:
 *   const { startTestApp } = require('./support/test-app');
 *   let app;
 *   before(async () => { app = await startTestApp(); });
 *   after(() => app.close());
 *   const amy = app.client();        // a browser with its own cookies
 *   await amy.post('/api/auth/login', { identifier: 'amy', password: '...' });
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startMealDbStub } = require('./mealdb-stub');

/** A minimal "browser": remembers its session cookie between requests. */
class TestClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookie = '';
  }

  async request(method, url, body, headers = {}) {
    const options = { method, headers: { ...headers }, redirect: 'manual' };
    if (this.cookie) options.headers.Cookie = this.cookie;
    if (body !== undefined) {
      options.headers['Content-Type'] = options.headers['Content-Type'] || 'application/json';
      options.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const response = await fetch(this.baseUrl + url, options);
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];

    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Not JSON (e.g. an HTML page); keep the text.
    }
    return { status: response.status, headers: response.headers, body: json, text };
  }

  get(url, headers) {
    return this.request('GET', url, undefined, headers);
  }

  post(url, body, headers) {
    return this.request('POST', url, body, headers);
  }

  put(url, body, headers) {
    return this.request('PUT', url, body, headers);
  }

  patch(url, body, headers) {
    return this.request('PATCH', url, body, headers);
  }

  delete(url, body, headers) {
    return this.request('DELETE', url, body, headers);
  }

  /** Registers and logs in (registration starts a session). */
  async register(username, password = 'secret123') {
    const res = await this.post('/api/auth/register', {
      username,
      email: `${username}@example.com`,
      password,
      confirmPassword: password,
    });
    if (res.status !== 201) throw new Error(`Register ${username} failed: ${res.text}`);
    return res.body.user;
  }
}

async function startTestApp() {
  const stub = await startMealDbStub();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recipeshelf-test-'));

  // Configuration must be set before the app's modules are loaded.
  process.env.NODE_ENV = 'test';
  process.env.DB_PATH = path.join(tempDir, 'test.db');
  process.env.SESSION_SECRET = 'test-secret-for-automated-tests-only';
  process.env.MEALDB_BASE_URL = stub.baseUrl;
  process.env.MEALDB_API_KEY = '1';

  const app = require('../../src/app');
  const db = require('../../src/db/connection');

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  return {
    baseUrl,
    db,
    client: () => new TestClient(baseUrl),
    async close() {
      server.closeAllConnections(); // fetch keeps connections open; end them
      await new Promise((done) => server.close(done));
      await stub.close();
      db.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

module.exports = { startTestApp };
