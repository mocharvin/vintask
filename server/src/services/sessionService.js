import {
    DEFAULT_SESSION_TTL_MS,
    generateRandomToken,
    hashSessionToken,
    toPublicUser
} from '../utils/security.js';

/**
 * Creates a new PostgreSQL-backed session and returns the raw cookie token.
 * @param {import('pg').Pool} pool
 * @param {string} userId
 * @param {number} [ttlMs=DEFAULT_SESSION_TTL_MS]
 */
export async function createSession(pool, userId, ttlMs = DEFAULT_SESSION_TTL_MS) {
    const rawToken = generateRandomToken(32);
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + ttlMs);

    await pool.query(
        `
        INSERT INTO sessions (token_hash, user_id, expires_at)
        VALUES ($1, $2, $3)
        `,
        [tokenHash, userId, expiresAt]
    );

    return { rawToken, expiresAt };
}

/**
 * Rotates an existing session (invalidating old token if present) and creates a new one.
 * @param {import('pg').Pool} pool
 * @param {string} userId
 * @param {string | undefined} previousRawToken
 * @param {number} [ttlMs=DEFAULT_SESSION_TTL_MS]
 */
export async function rotateSession(pool, userId, previousRawToken, ttlMs = DEFAULT_SESSION_TTL_MS) {
    if (previousRawToken) {
        await deleteSessionByToken(pool, previousRawToken);
    }
    return createSession(pool, userId, ttlMs);
}

/**
 * Looks up a non-expired session by raw token and returns its associated public user.
 * @param {import('pg').Pool} pool
 * @param {string} rawToken
 */
export async function findValidSession(pool, rawToken) {
    if (!rawToken || typeof rawToken !== 'string') {
        return null;
    }
    const tokenHash = hashSessionToken(rawToken);
    const result = await pool.query(
        `
        SELECT
            s.id AS session_id,
            s.expires_at,
            u.id,
            u.username,
            u.name,
            u.role,
            u.created_at,
            u.updated_at
        FROM sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1
          AND s.expires_at > NOW()
        LIMIT 1
        `,
        [tokenHash]
    );

    if (result.rows.length === 0) {
        return null;
    }

    const row = result.rows[0];
    return {
        sessionId: row.session_id,
        expiresAt: row.expires_at,
        user: toPublicUser(row)
    };
}

/**
 * Deletes a session from PostgreSQL by raw token (logout / rotation).
 * @param {import('pg').Pool} pool
 * @param {string} rawToken
 */
export async function deleteSessionByToken(pool, rawToken) {
    if (!rawToken || typeof rawToken !== 'string') {
        return;
    }
    const tokenHash = hashSessionToken(rawToken);
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

/**
 * Removes expired sessions from PostgreSQL.
 * @param {import('pg').Pool} pool
 */
export async function purgeExpiredSessions(pool) {
    await pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
}
