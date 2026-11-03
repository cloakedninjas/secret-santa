const crypto = require('node:crypto');

/*
 * Compares two strings without leaking their contents through timing.
 * Both values are hashed first so that length differences don't leak either.
 *
  @param {string} a
  @param {string} b
 * @return {boolean}
 */
function safeEqual (a, b) {
  const hash = (value) => crypto.createHash('sha256').update(String(value)).digest();

  return crypto.timingSafeEqual(hash(a), hash(b));
}

/*
 * Sets a conservative set of security headers on every response.
 */
function securityHeaders (req, res, next) {
  res.set({
    'Content-Security-Policy': [
      'default-src \'self\'',
      'style-src \'self\' \'unsafe-inline\' https://fonts.googleapis.com',
      'font-src https://fonts.gstatic.com',
      'img-src \'self\' data:',
      'form-action \'self\'',
      'frame-ancestors \'none\'',
      'base-uri \'self\''
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin'
  });
  next();
}

/*
 * Creates a fixed-window, in-memory rate limiter keyed by client IP.
 *
  @param {{windowMs: number, max: number}} options
 * @return {{middleware: Function, hit: Function, reset: Function}}
 */
function createRateLimiter ({windowMs, max}) {
  const clients = new Map();

  const current = (key) => {
    const now = Date.now();
    let entry = clients.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = {count: 0, resetAt: now + windowMs};
      clients.set(key, entry);
    }

    return entry;
  };

  const sweep = setInterval(() => {
    const now = Date.now();
    clients.forEach((entry, key) => {
      if (entry.resetAt <= now) {
        clients.delete(key);
      }
    });
  }, windowMs);
  sweep.unref();

  return {
    // Counts a hit against the client, returns false once over the limit
    hit: (key) => {
      const entry = current(key);
      entry.count++;
      return entry.count <= max;
    },
    // True if the client is already over the limit (does not count)
    blocked: (key) => current(key).count >= max,
    reset: (key) => clients.delete(key)
  };
}

/*
 * Ensures the session has a CSRF token and exposes it to views.
 */
function csrfToken (req, res, next) {
  if (req.session) {
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    res.locals.csrfToken = req.session.csrfToken;
  }
  next();
}

/*
 * Rejects state-changing requests that don't carry the session's CSRF token.
 */
function verifyCsrf (req, res, next) {
  const expected = req.session && req.session.csrfToken;
  const actual = req.body && req.body._csrf;

  if (!expected || typeof actual !== 'string' || !safeEqual(actual, expected)) {
    res.status(403);
    res.send('Invalid CSRF token');
    return;
  }

  next();
}

module.exports = {safeEqual, securityHeaders, createRateLimiter, csrfToken, verifyCsrf};
