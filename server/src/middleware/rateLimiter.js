/**
 * Zero-dependency in-memory sliding-window rate limiter for auth endpoints.
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 25,
  message = 'Too many requests, please try again later.',
} = {}) {
  const hits = new Map();

  return function rateLimiter(req, res, next) {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;

    const timestamps = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (timestamps.length >= max) {
      const retryAfterSec = Math.ceil((timestamps[0] + windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        error: { message },
      });
    }

    timestamps.push(now);
    hits.set(key, timestamps);

    // Periodically prune stale keys to keep memory bounded
    if (hits.size > 5000) {
      for (const [ip, list] of hits.entries()) {
        if (!list.some((ts) => ts > cutoff)) hits.delete(ip);
      }
    }

    next();
  };
}
