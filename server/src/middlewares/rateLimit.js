/**
 * In-memory sliding-window rate limiter for login attempts.
 *
 * @param {{ windowMs?: number, maxAttempts?: number }} [options]
 */
export function createLoginRateLimiter({ windowMs = 15 * 60 * 1000, maxAttempts = 10 } = {}) {
    const attempts = new Map();

    return function loginRateLimiter(req, res, next) {
        const now = Date.now();
        const ip = req.ip || req.socket?.remoteAddress || 'unknown';
        const username =
            req.body && typeof req.body.username === 'string'
                ? req.body.username.trim().toLowerCase()
                : '';
        const key = `${ip}:${username}`;

        const timestamps = (attempts.get(key) || []).filter((ts) => now - ts < windowMs);

        if (timestamps.length >= maxAttempts) {
            const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - timestamps[0])) / 1000));
            res.setHeader('Retry-After', String(retryAfterSec));
            return res.status(429).json({
                error: 'Too Many Requests',
                message: 'Too many login attempts. Please try again later.'
            });
        }

        timestamps.push(now);
        attempts.set(key, timestamps);
        return next();
    };
}
