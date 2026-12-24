import crypto from 'node:crypto';

function hashTokenFragment(authHeader = '') {
  return crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 16);
}

function defaultKeyGenerator(req) {
  const auth = req.headers?.authorization || '';
  if (req.user?.id) return `user:${req.user.id}`;
  if (auth.startsWith('Bearer ') && auth.length > 10) {
    return `tok:${hashTokenFragment(auth)}`;
  }
  return `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
}

/**
 * Lightweight fixed-window HTTP rate limiter middleware with automatic cleanup
 * and standard RateLimit / Retry-After headers.
 */
export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 120,
  keyPrefix = 'api',
  message = 'Too many requests. Please wait a moment before trying again.',
  keyGenerator = defaultKeyGenerator,
  skip = () => false,
} = {}) {
  const hits = new Map();
  let lastPruneAt = Date.now();

  function pruneExpired(now) {
    if (now - lastPruneAt < windowMs && hits.size < 2000) return;
    lastPruneAt = now;
    for (const [k, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(k);
      }
    }
  }

  return function rateLimitMiddleware(req, res, next) {
    if (skip(req)) return next();

    const now = Date.now();
    pruneExpired(now);

    const key = `${keyPrefix}:${keyGenerator(req)}`;
    let record = hits.get(key);
    if (!record || record.resetAt <= now) {
      record = { count: 0, resetAt: now + windowMs };
      hits.set(key, record);
    }

    record.count += 1;
    const remaining = Math.max(0, maxRequests - record.count);
    const resetSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetSeconds));

    if (record.count > maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      return res.status(429).json({
        ok: false,
        code: 'TOO_MANY_REQUESTS',
        retryable: true,
        error: message,
      });
    }

    return next();
  };
}
