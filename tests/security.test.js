/**
 * Integration tests: security headers, CSRF protection, JSON-only bodies,
 * SQL injection attempts, safe errors and rate limiting.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/test-app');

let app;
let amy;
before(async () => {
  app = await startTestApp();
  amy = app.client();
  await amy.register('amy');
});
after(() => app.close());

describe('security headers', () => {
  it('sends a strict Content Security Policy and hides the framework', async () => {
    const res = await app.client().get('/');
    const csp = res.headers.get('content-security-policy');
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.ok(!csp.includes('unsafe-inline'));
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  it('marks the session cookie HttpOnly and SameSite', async () => {
    const res = await app.client().post('/api/auth/login', { identifier: 'amy', password: 'secret123' });
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  it('tells browsers not to cache API answers', async () => {
    const res = await amy.get('/api/auth/me');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });
});

describe('CSRF protection', () => {
  it('blocks data changes coming from another website', async () => {
    const res = await amy.post('/api/cookbook', { mealId: '52771' }, { Origin: 'https://evil.example' });
    assert.equal(res.status, 403);
  });

  it('accepts the same request from our own pages', async () => {
    const res = await amy.post('/api/cookbook', { mealId: '52771' }, { Origin: app.baseUrl });
    assert.equal(res.status, 201);
  });

  it('only accepts JSON bodies', async () => {
    const res = await amy.post('/api/cookbook', 'mealId=52844', {
      'Content-Type': 'application/x-www-form-urlencoded',
    });
    assert.equal(res.status, 415);
  });

  it('answers broken JSON with a clear 400', async () => {
    const res = await amy.post('/api/cookbook', '{"mealId":');
    assert.equal(res.status, 400);
    assert.match(res.body.error, /not valid JSON/);
  });
});

describe('injection and errors', () => {
  it('treats SQL in inputs as plain text', async () => {
    const login = await app.client().post('/api/auth/login', { identifier: "' OR 1=1 --", password: 'x' });
    assert.equal(login.status, 401);

    const search = await amy.get(`/api/cookbook?q=${encodeURIComponent("' OR 1=1 --")}`);
    assert.equal(search.status, 200);
    assert.equal(search.body.count, 0);

    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1, 'users table intact');
  });

  it('returns JSON 404 for unknown API routes and an HTML page for unknown pages', async () => {
    const api = await app.client().get('/api/nothing');
    assert.equal(api.status, 404);
    assert.equal(api.body.error, 'Not found');

    const page = await app.client().get('/nothing');
    assert.equal(page.status, 404);
    assert.match(page.text, /Page not found/);
  });
});

describe('rate limiting', () => {
  it('blocks login after 10 failed attempts', async () => {
    const attacker = app.client();
    const statuses = [];
    // One failed attempt already happened above (the SQL injection test).
    for (let i = 0; i < 10; i += 1) {
      const res = await attacker.post('/api/auth/login', { identifier: 'amy', password: 'guess123' });
      statuses.push(res.status);
    }
    assert.equal(statuses.at(-1), 429);
    assert.ok(statuses.slice(0, 8).every((s) => s === 401));
  });
});
