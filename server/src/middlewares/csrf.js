import { CSRF_COOKIE_NAME, parseCookies, timingSafeEqualStr } from '../utils/security.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractOriginFromHeader(value) {
    if (typeof value !== 'string' || !value.trim()) {
        return null;
    }
    try {
        return new URL(value).origin;
    } catch {
        return null;
    }
}

function isOriginAllowed(origin, req, allowedSet) {
    if (allowedSet.size > 0) {
        return allowedSet.has(origin);
    }
    const host = req.headers.host;
    if (!host) {
        return false;
    }
    return origin === `http://${host}` || origin === `https://${host}`;
}

/**
 * Origin/Referer validation middleware for all state-changing requests
 * (including login and registration) to block cross-origin CSRF attempts.
 *
 * @param {{ allowedOrigins?: string[] }} [options]
 */
export function createOriginValidation({ allowedOrigins = [] } = {}) {
    const allowedSet = new Set(allowedOrigins.filter(Boolean));

    return function originValidation(req, res, next) {
        if (!STATE_CHANGING_METHODS.has(req.method)) {
            return next();
        }

        const rawOrigin = req.headers.origin;
        if (typeof rawOrigin === 'string') {
            const parsedOrigin = extractOriginFromHeader(rawOrigin);
            if (!parsedOrigin || !isOriginAllowed(parsedOrigin, req, allowedSet)) {
                return res.status(403).json({
                    error: 'Forbidden',
                    message: 'Cross-origin request rejected.'
                });
            }
            return next();
        }

        const rawReferer = req.headers.referer;
        if (typeof rawReferer === 'string') {
            const parsedRefererOrigin = extractOriginFromHeader(rawReferer);
            if (!parsedRefererOrigin || !isOriginAllowed(parsedRefererOrigin, req, allowedSet)) {
                return res.status(403).json({
                    error: 'Forbidden',
                    message: 'Cross-origin referer rejected.'
                });
            }
        }

        return next();
    };
}

/**
 * Double-submit CSRF token middleware (`vintask_csrf` cookie must match `X-CSRF-Token` header)
 * for authenticated state-changing requests.
 */
export function createCsrfProtection({ allowedOrigins = [] } = {}) {
    const originCheck = createOriginValidation({ allowedOrigins });

    return function csrfProtection(req, res, next) {
        if (!STATE_CHANGING_METHODS.has(req.method)) {
            return next();
        }

        return originCheck(req, res, () => {
            const cookies = parseCookies(req.headers.cookie);
            const cookieToken = cookies[CSRF_COOKIE_NAME];
            const headerToken = req.headers['x-csrf-token'];

            if (
                !cookieToken ||
                typeof headerToken !== 'string' ||
                !timingSafeEqualStr(cookieToken, headerToken)
            ) {
                return res.status(403).json({
                    error: 'Forbidden',
                    message: 'Invalid or missing CSRF token.'
                });
            }

            return next();
        });
    };
}
