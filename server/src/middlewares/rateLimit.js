/**
 * Bounded in-memory sliding-window rate limiter for login attempts,
 * enforcing both per-IP and per-(IP + username) limits.
 *
 * @param {{
 *   windowMs?: number,
 *   maxAttempts?: number,
 *   maxIpAttempts?: number,
 *   maxTrackedKeys?: number
 * }} [options]
 */
export function createLoginRateLimiter({
    windowMs = 15 * 60 * 1000,
    maxAttempts = 10,
    maxIpAttempts = 30,
    maxTrackedKeys = 5000
} = {}) {
    const accountAttempts = new Map();
    const ipAttempts = new Map();

    function pruneMap(map, now) {
        for (const [k, list] of map.entries()) {
            const active = list.filter((ts) => now - ts < windowMs);
            if (active.length === 0) {
                map.delete(k);
            } else {
                map.set(k, active);
            }
        }
        while (map.size >= maxTrackedKeys) {
            const oldestKey = map.keys().next().value;
            if (oldestKey === undefined) {
                break;
            }
            map.delete(oldestKey);
        }
    }

    function recordAndCheck(map, key, limit, now) {
        if (map.size >= maxTrackedKeys && !map.has(key)) {
            pruneMap(map, now);
        }
        const active = (map.get(key) || []).filter((ts) => now - ts < windowMs);
        if (active.length >= limit) {
            const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - active[0])) / 1000));
            return { limited: true, retryAfterSec };
        }
        active.push(now);
        map.set(key, active);
        return { limited: false, retryAfterSec: 0 };
    }

    const middleware = function loginRateLimiter(req, res, next) {
        const now = Date.now();
        const ip = req.ip || req.socket?.remoteAddress || 'unknown';
        const username =
            req.body && typeof req.body.username === 'string'
                ? req.body.username.trim().toLowerCase()
                : '';

        const ipResult = recordAndCheck(ipAttempts, ip, maxIpAttempts, now);
        if (ipResult.limited) {
            res.setHeader('Retry-After', String(ipResult.retryAfterSec));
            return res.status(429).json({
                error: 'Too Many Requests',
                message: 'Too many login attempts from this IP. Please try again later.'
            });
        }

        const accountKey = `${ip}:${username}`;
        const accResult = recordAndCheck(accountAttempts, accountKey, maxAttempts, now);
        if (accResult.limited) {
            res.setHeader('Retry-After', String(accResult.retryAfterSec));
            return res.status(429).json({
                error: 'Too Many Requests',
                message: 'Too many login attempts. Please try again later.'
            });
        }

        return next();
    };

    middleware._getTrackedSizes = () => ({
        ipKeys: ipAttempts.size,
        accountKeys: accountAttempts.size
    });

    return middleware;
}
