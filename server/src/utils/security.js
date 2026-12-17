import crypto from 'node:crypto';
import argon2 from 'argon2';

export const SESSION_COOKIE_NAME = 'vintask_session';
export const CSRF_COOKIE_NAME = 'vintask_csrf';
export const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,50}$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
export const VALID_TASK_STATUSES = new Set(['TODO', 'IN_PROGRESS', 'DONE']);

/**
 * Hashes a plaintext password using Argon2id.
 * @param {string} password
 */
export async function hashPassword(password) {
    return argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1
    });
}

/**
 * Verifies a plaintext password against an Argon2id hash.
 * @param {string} hash
 * @param {string} password
 */
export async function verifyPassword(hash, password) {
    if (typeof hash !== 'string' || typeof password !== 'string') {
        return false;
    }
    try {
        return await argon2.verify(hash, password);
    } catch {
        return false;
    }
}

export function generateRandomToken(bytes = 32) {
    return crypto.randomBytes(bytes).toString('hex');
}

export function hashSessionToken(rawToken) {
    return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function timingSafeEqualStr(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') {
        return false;
    }
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) {
        return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Parses a raw Cookie header into a key/value map without external dependencies.
 * @param {string | undefined} header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
    const cookies = {};
    if (!header || typeof header !== 'string') {
        return cookies;
    }
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) {
            continue;
        }
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) {
            try {
                cookies[key] = decodeURIComponent(val);
            } catch {
                cookies[key] = val;
            }
        }
    }
    return cookies;
}

export function isValidUuid(value) {
    return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidUsername(value) {
    return typeof value === 'string' && USERNAME_REGEX.test(value.trim());
}

export function isValidIsoDate(value) {
    if (typeof value !== 'string') {
        return false;
    }
    const match = ISO_DATE_REGEX.exec(value.trim());
    if (!match) {
        return false;
    }
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const probe = new Date(Date.UTC(y, m - 1, d));
    return (
        probe.getUTCFullYear() === y &&
        probe.getUTCMonth() + 1 === m &&
        probe.getUTCDate() === d
    );
}

/**
 * Strips sensitive fields (such as password_hash) before returning a user object.
 * @param {Record<string, any>} row
 */
export function toPublicUser(row) {
    return {
        id: row.id,
        username: row.username,
        name: row.name,
        role: row.role,
        created_at: row.created_at,
        updated_at: row.updated_at
    };
}
