const AppError = require('../utils/AppError');

/**
 * Lightweight in-memory sliding-window rate limiter by client IP.
 * @param {{ windowMs?: number, max?: number, message?: string }} options
 */
function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 25,
  message = 'Too many requests. Please try again later.',
} = {}) {
  const hits = new Map();

  // Periodic cleanup of expired entries
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length) {
        hits.set(key, recent);
      } else {
        hits.delete(key);
      }
    }
  }, windowMs);
  if (cleanupTimer.unref) cleanupTimer.unref();

  return function rateLimitMiddleware(req, res, next) {
    if (process.env.NODE_ENV === 'test' && req.headers['x-test-rate-limit'] !== 'true') {
      return next();
    }

    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;

    const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= max) {
      const retryAfterSec = Math.ceil((recent[0] + windowMs - now) / 1000);
      res.set('Retry-After', String(Math.max(retryAfterSec, 1)));
      return next(new AppError(message, 429));
    }

    recent.push(now);
    hits.set(key, recent);
    return next();
  };
}

module.exports = { createRateLimiter };
