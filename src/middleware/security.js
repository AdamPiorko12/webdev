/**
 * Security middleware: HTTP security headers, rate limiting and a
 * same-origin check for requests that change data.
 */
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');

// ---------- Security headers (helmet) ----------

// Recipe photos come from TheMealDB. If MEALDB_BASE_URL points somewhere
// else (e.g. a local test server), allow images from there too.
const imageSources = new Set(["'self'", 'https://www.themealdb.com']);
try {
  imageSources.add(new URL(config.mealdb.baseUrl).origin);
} catch {
  // Invalid URL in .env: requests to TheMealDB will fail and say so.
}

/**
 * helmet sets headers such as Content-Security-Policy, X-Content-Type-Options,
 * Referrer-Policy and X-Frame-Options, and removes X-Powered-By.
 *
 * The Content Security Policy tells the browser to run only our own
 * scripts and styles (no inline code), so even if someone managed to
 * insert HTML into a page, any <script> in it would not run.
 */
const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: [...imageSources],
      connectSrc: ["'self'"], // the browser only talks to our own API
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"], // no one can show our pages in a frame
      formAction: ["'self'"],
      baseUri: ["'self'"],
      // Only ask browsers to upgrade to HTTPS when the site really uses it.
      upgradeInsecureRequests: config.isProduction ? [] : null,
    },
  },
  // HTTPS-only for a year, but only in production (localhost uses http).
  strictTransportSecurity: config.isProduction ? { maxAge: 31536000 } : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
});

// ---------- Rate limiting ----------

/** Builds a limiter that answers in JSON, like the rest of our API. */
function createLimiter({ windowMinutes, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    skipSuccessfulRequests,
    standardHeaders: 'draft-8', // RateLimit header tells the client its quota
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: message }),
  });
}

/** Login and registration: slows down password guessing. Only failures count. */
const authLimiter = createLimiter({
  windowMinutes: 15,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many attempts. Please wait 15 minutes and try again.',
});

/** Password change and account deletion, which also check a password. */
const passwordLimiter = createLimiter({
  windowMinutes: 15,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many password attempts. Please wait 15 minutes and try again.',
});

/** Recipe search: each search can make several requests to TheMealDB. */
const searchLimiter = createLimiter({
  windowMinutes: 1,
  limit: 60,
  message: 'Too many searches in a short time. Please wait a minute and try again.',
});

/** A general ceiling for everything under /api. */
const apiLimiter = createLimiter({
  windowMinutes: 15,
  limit: 600,
  message: 'Too many requests. Please wait a few minutes and try again.',
});

// ---------- Same-origin check (CSRF protection) ----------

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Requests that change data must come from our own pages.
 * Browsers send an Origin header with these requests; if it names another
 * website, the request is refused. Together with the SameSite=Lax cookie
 * and JSON-only bodies, this stops cross-site request forgery (another
 * site making a logged-in user's browser change their data).
 */
function requireSameOrigin(req, res, next) {
  if (!UNSAFE_METHODS.has(req.method)) return next();

  const ownOrigin = `${req.protocol}://${req.get('host')}`;
  const origin = req.get('origin');
  const referer = req.get('referer');

  const fromOtherSite = origin
    ? origin !== ownOrigin
    : Boolean(referer) && !referer.startsWith(`${ownOrigin}/`);

  if (fromOtherSite) {
    return res.status(403).json({ error: 'This request did not come from RecipeShelf, so it was blocked.' });
  }
  next();
}

/**
 * Requests that send data must send JSON. HTML forms on other websites
 * cannot send JSON to us, which is another layer of CSRF protection.
 */
function requireJsonBody(req, res, next) {
  const hasBody = Number(req.get('content-length') || 0) > 0 || req.get('transfer-encoding');
  if (UNSAFE_METHODS.has(req.method) && hasBody && !req.is('application/json')) {
    return res.status(415).json({ error: 'Requests must be sent as JSON.' });
  }
  next();
}

module.exports = {
  securityHeaders,
  authLimiter,
  passwordLimiter,
  searchLimiter,
  apiLimiter,
  requireSameOrigin,
  requireJsonBody,
};
