/**
 * Integration tests: public recipe search, filters and recipe details,
 * using a fake TheMealDB (tests/support/mealdb-stub.js).
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/test-app');

let app;
let visitor;
before(async () => {
  app = await startTestApp();
  visitor = app.client(); // no login: discovery is public
});
after(() => app.close());

const names = (res) => res.body.recipes.map((r) => r.name);

describe('search', () => {
  it('searches by name without logging in', async () => {
    const res = await visitor.get('/api/recipes/search?q=pasta');
    assert.equal(res.status, 200);
    assert.deepEqual(names(res).sort(), ['Chicken Alfredo Pasta', 'Pasta e Fagioli']);
  });

  it('combines up to 3 ingredients (all must match)', async () => {
    const res = await visitor.get('/api/recipes/search?type=ingredient&q=chicken,%20garlic');
    assert.deepEqual(names(res).sort(), ['Chicken Alfredo Pasta', 'Chicken Handi']);
    assert.equal(res.body.notices.length, 1);

    const tooMany = await visitor.get('/api/recipes/search?type=ingredient&q=a,b,c,d');
    assert.equal(tooMany.status, 400);
  });

  it('finds newer recipes filed under a country, and names the cuisine', async () => {
    const res = await visitor.get('/api/recipes/search?cuisine=Brazilian');
    assert.deepEqual(names(res).sort(), ['Acaraje fritters', 'Moqueca']);
    assert.ok(res.body.recipes.every((r) => r.area === 'Brazilian'));
  });

  it('combines a search with category and cuisine filters, and sorts', async () => {
    const res = await visitor.get('/api/recipes/search?q=pasta&category=Chicken&cuisine=Italian');
    assert.deepEqual(names(res), ['Chicken Alfredo Pasta']);

    const sorted = await visitor.get('/api/recipes/search?cuisine=Italian&sort=name-desc');
    const list = names(sorted);
    assert.deepEqual(list, [...list].sort((a, b) => b.localeCompare(a)));
  });

  it('rejects unknown filters and unsafe input with 400', async () => {
    for (const query of ['category=Sweets', 'cuisine=Atlantis', 'q=pasta&sort=random', 'q=%3Cscript%3E', '']) {
      const res = await visitor.get(`/api/recipes/search?${query}`);
      assert.equal(res.status, 400, query);
      assert.ok(res.body.error);
    }
  });

  it('reports a TheMealDB failure as 502 without internal details', async () => {
    const res = await visitor.get('/api/recipes/search?q=boom');
    assert.equal(res.status, 502);
    assert.match(res.body.error, /not responding/);
    assert.ok(!res.text.includes('at '), 'no stack trace');
  });

  it('lists categories and cuisines for the filter menus', async () => {
    const res = await visitor.get('/api/recipes/options');
    assert.ok(res.body.categories.includes('Seafood'));
    assert.ok(res.body.cuisines.includes('Brazilian'));
  });
});

describe('recipe details', () => {
  it('returns ingredients and steps, and removes unsafe links', async () => {
    const res = await visitor.get('/api/recipes/52771');
    assert.equal(res.status, 200);
    const { recipe } = res.body;
    assert.equal(recipe.name, 'Spicy Arrabiata Penne');
    assert.equal(recipe.ingredients.length, 3);
    assert.deepEqual(recipe.steps, ['Prepare everything.', 'Cook for 20 minutes.']);
    assert.equal(recipe.source, '', 'javascript: link must be dropped');
    assert.ok(recipe.youtube.startsWith('https://'));
  });

  it('answers 404 for a missing recipe and 400 for a bad id', async () => {
    assert.equal((await visitor.get('/api/recipes/1')).status, 404);
    assert.equal((await visitor.get('/api/recipes/abc')).status, 400);
  });
});
