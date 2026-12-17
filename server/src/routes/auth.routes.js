import { Router } from 'express';
import {
    SESSION_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    DEFAULT_SESSION_TTL_MS,
    hashPassword,
    verifyPassword,
    generateRandomToken,
    parseCookies,
    isValidUsername,
    toPublicUser
} from '../utils/security.js';
import { createSession, rotateSession, deleteSessionByToken } from '../services/sessionService.js';
import { env } from '../config/env.js';

function setAuthCookies(res, rawSessionToken, expiresAt) {
    const isProd = env.nodeEnv === 'production';
    const maxAge = Math.max(0, expiresAt.getTime() - Date.now());
    const csrfToken = generateRandomToken(24);

    res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProd,
        path: '/',
        maxAge
    });

    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
        httpOnly: false,
        sameSite: 'lax',
        secure: isProd,
        path: '/',
        maxAge
    });

    return csrfToken;
}

function clearAuthCookies(res) {
    const isProd = env.nodeEnv === 'production';
    res.clearCookie(SESSION_COOKIE_NAME, { httpOnly: true, sameSite: 'lax', secure: isProd, path: '/' });
    res.clearCookie(CSRF_COOKIE_NAME, { httpOnly: false, sameSite: 'lax', secure: isProd, path: '/' });
}

/**
 * Creates `/api/auth` routes: register, login, logout, me.
 */
export function createAuthRouter({
    pool,
    requireAuth,
    csrfProtection,
    loginRateLimiter,
    sessionTtlMs = DEFAULT_SESSION_TTL_MS
}) {
    const router = Router();

    router.post('/register', async (req, res, next) => {
        try {
            const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
            const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
            const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

            if (!isValidUsername(rawUsername)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Username must be 3-50 characters (letters, numbers, ., _, -).'
                });
            }

            if (rawName.length < 1 || rawName.length > 120) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Name must be between 1 and 120 characters.'
                });
            }

            if (rawPassword.length < 8 || rawPassword.length > 128) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Password must be between 8 and 128 characters.'
                });
            }

            const passwordHash = await hashPassword(rawPassword);

            // Always assign 'user' role to prevent privilege escalation via request body
            const inserted = await pool.query(
                `
                INSERT INTO users (username, name, password_hash, role)
                VALUES ($1, $2, $3, 'user')
                RETURNING id, username, name, role, created_at, updated_at
                `,
                [rawUsername, rawName, passwordHash]
            );

            const user = toPublicUser(inserted.rows[0]);
            const { rawToken, expiresAt } = await createSession(pool, user.id, sessionTtlMs);
            setAuthCookies(res, rawToken, expiresAt);

            return res.status(201).json({ user });
        } catch (err) {
            if (err && err.code === '23505') {
                return res.status(409).json({
                    error: 'Conflict',
                    message: 'Username is already taken.'
                });
            }
            return next(err);
        }
    });

    router.post('/login', loginRateLimiter, async (req, res, next) => {
        try {
            const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
            const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

            if (!rawUsername || !rawPassword) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Username and password are required.'
                });
            }

            const result = await pool.query(
                `
                SELECT id, username, name, password_hash, role, created_at, updated_at
                FROM users
                WHERE LOWER(username) = LOWER($1)
                LIMIT 1
                `,
                [rawUsername]
            );

            if (result.rows.length === 0) {
                return res.status(401).json({
                    error: 'Unauthorized',
                    message: 'Invalid username or password.'
                });
            }

            const row = result.rows[0];
            const valid = await verifyPassword(row.password_hash, rawPassword);
            if (!valid) {
                return res.status(401).json({
                    error: 'Unauthorized',
                    message: 'Invalid username or password.'
                });
            }

            // Rotate any existing session token on login
            const cookies = parseCookies(req.headers.cookie);
            const previousToken = cookies[SESSION_COOKIE_NAME];
            const { rawToken, expiresAt } = await rotateSession(
                pool,
                row.id,
                previousToken,
                sessionTtlMs
            );
            setAuthCookies(res, rawToken, expiresAt);

            return res.status(200).json({ user: toPublicUser(row) });
        } catch (err) {
            return next(err);
        }
    });

    router.post('/logout', requireAuth, csrfProtection, async (req, res, next) => {
        try {
            await deleteSessionByToken(pool, req.sessionToken);
            clearAuthCookies(res);
            return res.status(200).json({ message: 'Logged out successfully.' });
        } catch (err) {
            return next(err);
        }
    });

    router.get('/me', requireAuth, (req, res) => {
        return res.status(200).json({ user: req.user });
    });

    return router;
}
