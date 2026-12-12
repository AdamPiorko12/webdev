/**
 * Unit tests for input validation (no server or database needed).
 * Run all tests with: npm test
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  validateUsername,
  validateEmail,
  validatePassword,
  validateBio,
  collectErrors,
} = require('../src/utils/validation');
const {
  validateMealId,
  validateRating,
  validateStatus,
  normaliseTags,
  parseCookbookFilters,
} = require('../src/utils/cookbook-validation');

describe('account validation', () => {
  it('accepts valid usernames and rejects bad ones', () => {
    assert.equal(validateUsername('grats_99'), null);
    assert.ok(validateUsername('ab')); // too short
    assert.ok(validateUsername('has space'));
    assert.ok(validateUsername('<script>'));
    assert.ok(validateUsername(''));
  });

  it('checks email format', () => {
    assert.equal(validateEmail('student@mytudublin.ie'), null);
    assert.ok(validateEmail('not-an-email'));
    assert.ok(validateEmail('a@b'));
  });

  it('requires 8+ characters with a letter and a number', () => {
    assert.equal(validatePassword('secret123'), null);
    assert.ok(validatePassword('short1'));
    assert.ok(validatePassword('onlyletters'));
    assert.ok(validatePassword('12345678'));
    assert.ok(validatePassword(`a1${'x'.repeat(80)}`)); // over bcrypt's 72-byte limit
  });

  it('limits bio length', () => {
    assert.equal(validateBio('I like pasta'), null);
    assert.ok(validateBio('x'.repeat(501)));
  });

  it('collects only the failed checks', () => {
    assert.equal(collectErrors({ a: null, b: null }), null);
    assert.deepEqual(collectErrors({ a: null, b: 'Bad' }), { b: 'Bad' });
  });
});

describe('cookbook validation', () => {
  it('accepts numeric TheMealDB ids only', () => {
    assert.equal(validateMealId('52772'), null);
    assert.ok(validateMealId('1 OR 1=1'));
    assert.ok(validateMealId(52772)); // must be a string
  });

  it('accepts ratings 1 to 5 or null', () => {
    assert.equal(validateRating(null), null);
    assert.equal(validateRating(5), null);
    assert.ok(validateRating(0));
    assert.ok(validateRating(6));
    assert.ok(validateRating(3.5));
    assert.ok(validateRating('4'));
  });

  it('accepts only the three statuses', () => {
    assert.equal(validateStatus('want_to_cook'), null);
    assert.equal(validateStatus('favourite'), null);
    assert.ok(validateStatus('eaten'));
    assert.ok(validateStatus('constructor')); // not fooled by object properties
  });

  it('cleans tags: trims, removes duplicates ignoring case, drops empties', () => {
    assert.deepEqual(normaliseTags(' Quick, spicy,quick ,  meal   prep , ').tags, ['Quick', 'spicy', 'meal prep']);
    assert.deepEqual(normaliseTags(['a', 'A']).tags, ['a']);
  });

  it('rejects unsafe or oversized tags', () => {
    assert.ok(normaliseTags('<script>').error);
    assert.ok(normaliseTags('x'.repeat(31)).error);
    assert.ok(normaliseTags(Array.from({ length: 11 }, (_, i) => `t${i}`)).error);
    assert.ok(normaliseTags(42).error);
  });

  it('parses cookbook filters and rejects unknown values', () => {
    const sorts = ['updated', 'name-asc'];
    const { filters } = parseCookbookFilters({ status: 'tried', rating: '4', sort: 'name-asc' }, sorts);
    assert.equal(filters.status, 'tried');
    assert.equal(filters.minRating, 4);
    assert.equal(parseCookbookFilters({ rating: 'none' }, sorts).filters.unrated, true);
    assert.ok(parseCookbookFilters({ sort: 'name; DROP TABLE users' }, sorts).error);
    assert.ok(parseCookbookFilters({ rating: '9' }, sorts).error);
    assert.ok(parseCookbookFilters({ status: 'eaten' }, sorts).error);
  });
});
