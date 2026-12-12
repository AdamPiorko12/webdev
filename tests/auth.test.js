/**
 * Integration tests: registration, login, sessions, profile and account
 * deletion, against the real app with a temporary database.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/test-app');

let app;
before(async () => {
  app = await startTestApp();
});
after(() => app.close());

describe('registration and login', () => {
  it('rejects invalid registrations with a message per field', async () => {
    const res = await app.client().post('/api/auth/register', {
      username: 'a b',
      email: 'nope',
      password: 'short',
      confirmPassword: 'other',
    });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.fields).sort(), ['confirmPassword', 'email', 'password', 'username']);
  });

  it('registers, stores a bcrypt hash (never the password) and logs in', async () => {
    const amy = app.client();
    const user = await amy.register('amy');
    assert.equal(user.username, 'amy');
    assert.equal(user.password_hash, undefined, 'hash must never be sent to the browser');

    const row = app.db.prepare('SELECT password_hash FROM users WHERE username = ?').get('amy');
    assert.match(row.password_hash, /^\$2[aby]\$12\$/);
    assert.ok(!row.password_hash.includes('secret123'));

    const me = await amy.get('/api/auth/me');
    assert.equal(me.body.user.username, 'amy');
  });

  it('refuses a second account with the same username or email (any case)', async () => {
    const res = await app.client().post('/api/auth/register', {
      username: 'AMY',
      email: 'other@example.com',
      password: 'secret123',
      confirmPassword: 'secret123',
    });
    assert.equal(res.status, 409);
  });

  it('gives the same message for a wrong password and an unknown user', async () => {
    const wrongPassword = await app.client().post('/api/auth/login', { identifier: 'amy', password: 'wrong123' });
    const unknownUser = await app.client().post('/api/auth/login', { identifier: 'ghost', password: 'wrong123' });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownUser.status, 401);
    assert.equal(wrongPassword.body.error, unknownUser.body.error);
  });

  it('logs in with username or email, and logs out', async () => {
    const client = app.client();
    const byEmail = await client.post('/api/auth/login', { identifier: 'AMY@example.com', password: 'secret123' });
    assert.equal(byEmail.status, 200);

    await client.post('/api/auth/logout', {});
    const me = await client.get('/api/auth/me');
    assert.equal(me.body.user, null);
  });
});

describe('private area', () => {
  it('redirects logged-out visitors from private pages to login', async () => {
    const res = await app.client().get('/profile');
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/login?next=%2Fprofile');
  });

  it('answers 401 for private API routes when logged out', async () => {
    assert.equal((await app.client().get('/api/profile')).status, 401);
    assert.equal((await app.client().get('/api/cookbook')).status, 401);
  });

  it('does not serve private pages as static files', async () => {
    const res = await app.client().get('/private/profile.html');
    assert.equal(res.status, 404);
  });
});

describe('profile', () => {
  it('edits the profile and validates the email', async () => {
    const ben = app.client();
    await ben.register('ben');

    const bad = await ben.put('/api/profile', { email: 'bad', displayName: '', bio: '' });
    assert.equal(bad.status, 400);

    const ok = await ben.put('/api/profile', { email: 'ben2@example.com', displayName: 'Ben', bio: 'Pasta fan' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.displayName, 'Ben');

    const taken = await ben.put('/api/profile', { email: 'amy@example.com', displayName: '', bio: '' });
    assert.equal(taken.status, 409);
  });

  it('changing the password logs out other devices', async () => {
    const phone = app.client();
    const laptop = app.client();
    await phone.register('cara');
    await laptop.post('/api/auth/login', { identifier: 'cara', password: 'secret123' });

    const res = await phone.put('/api/profile/password', {
      currentPassword: 'secret123',
      newPassword: 'newpass456',
      confirmPassword: 'newpass456',
    });
    assert.equal(res.status, 200);
    assert.equal((await phone.get('/api/auth/me')).body.user.username, 'cara');
    assert.equal((await laptop.get('/api/auth/me')).body.user, null);
  });

  it('deleting the account needs the password and removes the user and their cookbook', async () => {
    const dan = app.client();
    const user = await dan.register('dan');
    await dan.post('/api/cookbook', { mealId: '52771' });

    const wrong = await dan.delete('/api/profile', { password: 'wrong123' });
    assert.equal(wrong.status, 400);

    const res = await dan.delete('/api/profile', { password: 'secret123' });
    assert.equal(res.status, 200);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').get(user.id).n, 0);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM saved_recipes WHERE user_id = ?').get(user.id).n, 0);
    assert.equal((await dan.get('/api/auth/me')).body.user, null);
  });
});
