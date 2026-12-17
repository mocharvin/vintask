import { CSRF_COOKIE_NAME, parseCookies, timingSafeEqualStr } from '../utils/security.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF protection middleware combining Origin verification and double-submit token check
 * (`vintask_csrf` cookie must match `X-CSRF-Token` header on state-changing requests).
 *
 * @param {{ allowedOrigins?: string[] }} [options]
 */
export function createCsrfProtection({ allowedOrigins = [] } = {}) {
    const allowedSet = new Set(allowedOrigins.filter(Boolean));

    return function csrfProtection(req, res, next) {
        if (!STATE_CHANGING_METHODS.has(req.method)) {
            return next();
        }

        const origin = req.headers.origin;
        if (origin && allowedSet.size > 0 && !allowedSet.has(origin)) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'CSRF origin validation failed.'
            });
        }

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
    };
}
