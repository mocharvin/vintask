import { SESSION_COOKIE_NAME, parseCookies, isValidUuid } from '../utils/security.js';
import { findValidSession } from '../services/sessionService.js';

/**
 * Authentication middleware validating HttpOnly session cookie against PostgreSQL.
 * @param {import('pg').Pool} pool
 */
export function createRequireAuth(pool) {
    return async function requireAuth(req, res, next) {
        try {
            const cookies = parseCookies(req.headers.cookie);
            const rawToken = cookies[SESSION_COOKIE_NAME];

            if (!rawToken) {
                return res.status(401).json({
                    error: 'Unauthorized',
                    message: 'Authentication required.'
                });
            }

            const session = await findValidSession(pool, rawToken);
            if (!session) {
                return res.status(401).json({
                    error: 'Unauthorized',
                    message: 'Session is invalid or expired.'
                });
            }

            req.user = session.user;
            req.sessionToken = rawToken;
            return next();
        } catch (err) {
            return next(err);
        }
    };
}

/**
 * Role-based authorization middleware.
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
    const allowed = new Set(allowedRoles);
    return function roleGuard(req, res, next) {
        if (!req.user) {
            return res.status(401).json({
                error: 'Unauthorized',
                message: 'Authentication required.'
            });
        }
        if (!allowed.has(req.user.role)) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Insufficient permissions.'
            });
        }
        return next();
    };
}

/**
 * Ownership & role-based authorization middleware for single-task routes (`:id`).
 * Attaches `req.task` on success.
 * @param {import('pg').Pool} pool
 */
export function createRequireTaskAccess(pool) {
    return async function requireTaskAccess(req, res, next) {
        try {
            const taskId = req.params.id;
            if (!isValidUuid(taskId)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Invalid task ID format.'
                });
            }

            const result = await pool.query(
                `
                SELECT id, user_id, course_id, title, description,
                       TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
                       status, created_at, updated_at
                FROM tasks
                WHERE id = $1
                LIMIT 1
                `,
                [taskId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Not Found',
                    message: 'Task not found.'
                });
            }

            const task = result.rows[0];
            if (req.user.role !== 'admin' && task.user_id !== req.user.id) {
                return res.status(403).json({
                    error: 'Forbidden',
                    message: 'You do not have permission to access this task.'
                });
            }

            req.task = task;
            return next();
        } catch (err) {
            return next(err);
        }
    };
}
