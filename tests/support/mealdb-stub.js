/**
 * A tiny fake TheMealDB used by the automated tests, so they run offline
 * and always see the same data. It copies the real API's response shapes,
 * including newer recipes filed only under a country (strArea is null).
 */
const http = require('node:http');

const recipe = (id, name, category, area, country, ingredients) => ({ id, name, category, area, country, ingredients });

const RECIPES = [
  recipe('52771', 'Spicy Arrabiata Penne', 'Vegetarian', 'Italian', 'Italy', ['penne rigate', 'olive oil', 'garlic']),
  recipe('52844', 'Lasagne', 'Pasta', 'Italian', 'Italy', ['beef', 'garlic', 'lasagne sheets']),
  recipe('53086', 'Pasta e Fagioli', 'Pasta', 'Italian', 'Italy', ['pasta', 'beans', 'garlic']),
  recipe('52795', 'Chicken Handi', 'Chicken', 'Indian', 'India', ['chicken', 'garlic', 'onion']),
  recipe('52796', 'Chicken Alfredo Pasta', 'Chicken', 'Italian', 'Italy', ['chicken', 'pasta', 'garlic']),
  recipe('53483', 'Acaraje fritters', 'Seafood', null, 'Brazil', ['black-eyed peas', 'shrimp']),
  recipe('53484', 'Moqueca', 'Seafood', null, 'Brazil', ['fish', 'coconut milk', 'garlic']),
];
const CUISINES = [['Brazilian', 'Brazil'], ['Indian', 'India'], ['Italian', 'Italy'], ['Japanese', 'Japan']];
const CATEGORIES = ['Chicken', 'Pasta', 'Seafood', 'Vegetarian'];

function fullMeal(r) {
  const meal = {
    idMeal: r.id,
    strMeal: r.name,
    strCategory: r.category,
    strArea: r.area,
    strCountry: r.country,
    strInstructions: 'STEP 1\r\nPrepare everything.\r\nCook for 20 minutes.',
    strMealThumb: `https://www.themealdb.com/images/media/meals/${r.id}.jpg`,
    strTags: 'Dinner',
    strYoutube: 'https://www.youtube.com/watch?v=example',
    strSource: 'javascript:alert(1)', // must be removed by our server
  };
  for (let i = 1; i <= 20; i += 1) {
    meal[`strIngredient${i}`] = r.ingredients[i - 1] || '';
    meal[`strMeasure${i}`] = r.ingredients[i - 1] ? '1 cup' : '';
  }
  return meal;
}

const brief = (r) => ({
  strMeal: r.name,
  strMealThumb: `https://www.themealdb.com/images/media/meals/${r.id}.jpg`,
  idMeal: r.id,
  strArea: r.area,
  strCountry: r.country,
});

function handle(req, res) {
  const url = new URL(req.url, 'http://stub');
  const endpoint = url.pathname.split('/').pop();
  const param = (name) => (url.searchParams.get(name) || '').toLowerCase();
  const send = (meals) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ meals: meals.length ? meals : null }));
  };

  if (param('s') === 'boom') {
    res.writeHead(500);
    res.end('server error');
    return;
  }
  if (endpoint === 'search.php') return send(RECIPES.filter((r) => r.name.toLowerCase().includes(param('s'))).map(fullMeal));
  if (endpoint === 'lookup.php') return send(RECIPES.filter((r) => r.id === param('i')).map(fullMeal));
  if (endpoint === 'random.php') return send([fullMeal(RECIPES[0])]);
  if (endpoint === 'list.php' && param('c') === 'list') return send(CATEGORIES.map((c) => ({ strCategory: c })));
  if (endpoint === 'list.php' && param('a') === 'list') {
    return send(CUISINES.map(([area, country]) => ({ strArea: area, strCountry: country })));
  }
  if (endpoint === 'filter.php' && url.searchParams.has('i')) {
    return send(RECIPES.filter((r) => r.ingredients.includes(param('i').replace(/_/g, ' '))).map(brief));
  }
  if (endpoint === 'filter.php' && url.searchParams.has('c')) {
    return send(RECIPES.filter((r) => r.category.toLowerCase() === param('c')).map(brief));
  }
  if (endpoint === 'filter.php' && url.searchParams.has('a')) {
    // Like the real API: older recipes match strArea, newer ones the country.
    return send(
      RECIPES.filter((r) => (r.area ? r.area.toLowerCase() === param('a') : r.country.toLowerCase() === param('a'))).map(brief)
    );
  }
  res.writeHead(404);
  res.end();
}

/** Starts the stub on a free port. Returns { baseUrl, close }. */
function startMealDbStub() {
  return new Promise((resolve) => {
    const server = http.createServer(handle);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}/api/json/v1`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

module.exports = { startMealDbStub };
