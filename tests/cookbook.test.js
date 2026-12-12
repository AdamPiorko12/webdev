/**
 * Integration tests: personal cookbook CRUD, filters and ownership.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/test-app');

let app;
let amy;
let ben;
before(async () => {
  app = await startTestApp();
  amy = app.client();
  ben = app.client();
  await amy.register('amy');
  await ben.register('ben');
});
after(() => app.close());

describe('saving recipes', () => {
  it('saves a recipe using details from TheMealDB, not the browser', async () => {
    const res = await amy.post('/api/cookbook', { mealId: '52771', name: 'Fake name' });
    assert.equal(res.status, 201);
    assert.equal(res.body.savedRecipe.name, 'Spicy Arrabiata Penne');
    assert.equal(res.body.savedRecipe.status, 'want_to_cook');
  });

  it('refuses to save the same recipe twice', async () => {
    const res = await amy.post('/api/cookbook', { mealId: '52771' });
    assert.equal(res.status, 409);
  });

  it('refuses unknown or invalid recipe ids', async () => {
    assert.equal((await amy.post('/api/cookbook', { mealId: '1' })).status, 404);
    assert.equal((await amy.post('/api/cookbook', { mealId: '1 OR 1=1' })).status, 400);
  });
});

describe('editing', () => {
  it('updates notes, rating, status and tags, and keeps them in SQLite', async () => {
    const { id } = (await amy.get('/api/cookbook/meal/52771')).body.savedRecipe;
    const res = await amy.patch(`/api/cookbook/${id}`, {
      notes: '  Less chilli  ',
      rating: '4',
      status: 'favourite',
      tags: 'Quick, spicy, quick',
    });
    assert.equal(res.status, 200);

    const saved = (await amy.get(`/api/cookbook/${id}`)).body.savedRecipe;
    assert.equal(saved.notes, 'Less chilli');
    assert.equal(saved.rating, 4);
    assert.equal(saved.status, 'favourite');
    assert.deepEqual(saved.tags, ['Quick', 'spicy']);
  });

  it('rejects invalid values and changes nothing', async () => {
    const { id } = (await amy.get('/api/cookbook/meal/52771')).body.savedRecipe;
    const res = await amy.patch(`/api/cookbook/${id}`, { rating: 9, status: 'eaten', tags: ['<b>'] });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.fields).sort(), ['rating', 'status', 'tags']);
    assert.equal((await amy.get(`/api/cookbook/${id}`)).body.savedRecipe.rating, 4);
  });
});

describe('ownership', () => {
  it("another user cannot read, edit or delete someone's saved recipe", async () => {
    const { id } = (await amy.get('/api/cookbook/meal/52771')).body.savedRecipe;
    assert.equal((await ben.get(`/api/cookbook/${id}`)).status, 404);
    assert.equal((await ben.patch(`/api/cookbook/${id}`, { notes: 'hacked' })).status, 404);
    assert.equal((await ben.delete(`/api/cookbook/${id}`)).status, 404);
    assert.equal((await amy.get(`/api/cookbook/${id}`)).body.savedRecipe.notes, 'Less chilli');
    assert.equal((await ben.get('/api/cookbook')).body.total, 0);
  });
});

describe('filters and sorting', () => {
  before(async () => {
    for (const mealId of ['52844', '53483', '52795']) await amy.post('/api/cookbook', { mealId });
    const list = (await amy.get('/api/cookbook')).body.recipes;
    const byMeal = Object.fromEntries(list.map((r) => [r.mealId, r.id]));
    await amy.patch(`/api/cookbook/${byMeal['52844']}`, { status: 'tried', rating: 2, notes: 'Use 50% less salt' });
    await amy.patch(`/api/cookbook/${byMeal['53483']}`, { tags: 'spicy' });
  });

  const mealIds = (res) => res.body.recipes.map((r) => r.mealId).sort();

  it('filters by status, minimum rating, unrated and tag', async () => {
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?status=tried')), ['52844']);
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?rating=3')), ['52771']);
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?rating=none')), ['52795', '53483']);
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?tag=SPICY')), ['52771', '53483']);
  });

  it('searches names and notes, treating % as a normal character', async () => {
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?q=lasagne')), ['52844']);
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?q=%25')), ['52844']); // only the note with "50%"
  });

  it('filters by cuisine using consistent cuisine names', async () => {
    assert.deepEqual(mealIds(await amy.get('/api/cookbook?area=Brazilian')), ['53483']);
  });

  it('sorts by rating with unrated recipes last', async () => {
    const res = await amy.get('/api/cookbook?sort=rating-desc');
    const ratings = res.body.recipes.map((r) => r.rating);
    assert.deepEqual(ratings, [4, 2, null, null]);
  });

  it('reports counts for the filter menus', async () => {
    const facets = (await amy.get('/api/cookbook/facets')).body;
    assert.equal(facets.total, 4);
    assert.equal(facets.statuses.favourite, 1);
    assert.deepEqual(facets.tags.find((t) => t.name.toLowerCase() === 'spicy'), { name: 'spicy', count: 2 });
  });
});

describe('deleting', () => {
  it('removes the recipe and cleans up unused tags', async () => {
    const { id } = (await amy.get('/api/cookbook/meal/52771')).body.savedRecipe;
    assert.equal((await amy.delete(`/api/cookbook/${id}`)).status, 200);
    assert.equal((await amy.get(`/api/cookbook/${id}`)).status, 404);

    const tags = app.db.prepare('SELECT name FROM tags WHERE name = ? COLLATE NOCASE').all('quick');
    assert.equal(tags.length, 0, 'tag used only by the deleted recipe is removed');
  });
});
