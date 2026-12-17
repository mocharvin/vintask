/**
 * Client-side Authentication Service (Prototype / Phase 1).
 *
 * SECURITY NOTICE:
 * Client-side authentication and authorization using LocalStorage are NOT
 * production-grade security. Passwords and session state stored in the browser
 * can be inspected or modified by any user via DevTools. This module exists
 * strictly as a temporary frontend abstraction until Phase 2/3 backend API
 * authentication (hashed passwords + HttpOnly session/JWT) is implemented.
 */

import {
    STORAGE_KEYS,
    readJsonRecord,
    readRecoverableArray,
    writeJsonRecord,
    removeRecord
} from './storage.js';
import { getUsers, setUsers, getCurrentUser, setCurrentUser } from '../state/store.js';
import { sanitizeTrimmedText } from '../utils/sanitize.js';

const DEFAULT_USERS = [
    { username: 'Admin', password: '123', name: 'Administrator', role: 'admin' }
];

/**
 * Validates and normalizes a raw user record from storage.
 * @param {unknown} raw
 */
export function normalizeUserRecord(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const username = sanitizeTrimmedText(raw.username);
    const name = sanitizeTrimmedText(raw.name) || username;
    const password = typeof raw.password === 'string' ? raw.password : '';
    const role = raw.role === 'admin' ? 'admin' : 'user';

    if (!username) {
        return null;
    }

    return { username, password, name, role };
}

/**
 * Returns a public-safe user object without exposing the password field in memory/session.
 * @param {{ username: string, name: string, role: string }} user
 */
export function toSessionUser(user) {
    return {
        username: user.username,
        name: user.name,
        role: user.role === 'admin' ? 'admin' : 'user'
    };
}

/**
 * Initializes user records from LocalStorage.
 * Seeds default Admin account only when storage is genuinely empty.
 * Preserves corrupted data backup if storage is malformed.
 *
 * @param {Storage} [customStorage]
 * @returns {{ status: string, recoveryWarning: string | null }}
 */
export function initUsers(customStorage) {
    const result = readRecoverableArray(STORAGE_KEYS.USERS, normalizeUserRecord, customStorage);

    if (result.status === 'empty') {
        const seeded = DEFAULT_USERS.map((u) => ({ ...u }));
        setUsers(seeded);
        writeJsonRecord(STORAGE_KEYS.USERS, seeded, customStorage);
        return { status: 'seeded', recoveryWarning: null };
    }

    if (result.status === 'corrupted') {
        // Keep in-memory default admin available so the app remains usable,
        // without overwriting the corrupted backup key.
        setUsers(DEFAULT_USERS.map((u) => ({ ...u })));
        return {
            status: 'corrupted',
            recoveryWarning: `Data akun di penyimpanan lokal rusak dan telah dicadangkan ke ${result.backupKey}.`
        };
    }

    setUsers(result.items);

    if (result.status === 'partial_recovery') {
        if (result.backupSaved) {
            writeJsonRecord(STORAGE_KEYS.USERS, result.items, customStorage);
            return {
                status: 'partial_recovery',
                recoveryWarning: `${result.droppedCount} data akun tidak valid dilewati (cadangan: ${result.backupKey}).`
            };
        }
        return {
            status: 'partial_recovery',
            recoveryWarning: `${result.droppedCount} data akun tidak valid dilewati di memori; penyimpanan asli tidak ditimpa karena cadangan gagal.`
        };
    }

    return { status: 'ok', recoveryWarning: null };
}

/**
 * Authenticates a user against stored accounts.
 *
 * @param {string} usernameInput
 * @param {string} passwordInput
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, user?: { username: string, name: string, role: string }, error?: string }}
 */
export function login(usernameInput, passwordInput, customStorage) {
    const username = sanitizeTrimmedText(usernameInput);
    const password = typeof passwordInput === 'string' ? passwordInput : '';

    if (!username || !password) {
        return { ok: false, error: 'Username dan password wajib diisi.' };
    }

    const users = getUsers();
    const matched = users.find(
        (u) => u.username.toLowerCase() === username.toLowerCase() && u.password === password
    );

    if (!matched) {
        return { ok: false, error: 'Username atau password salah!' };
    }

    const sessionUser = toSessionUser(matched);
    if (!writeJsonRecord(STORAGE_KEYS.SESSION, sessionUser, customStorage)) {
        return { ok: false, error: 'Gagal menyimpan sesi login ke penyimpanan lokal.' };
    }
    setCurrentUser(sessionUser);

    return { ok: true, user: sessionUser };
}

/**
 * Registers a new student ('user') account and starts a session.
 *
 * @param {string} fullNameInput
 * @param {string} usernameInput
 * @param {string} passwordInput
 * @param {Storage} [customStorage]
 * @returns {{ ok: boolean, user?: { username: string, name: string, role: string }, error?: string }}
 */
export function register(fullNameInput, usernameInput, passwordInput, customStorage) {
    const name = sanitizeTrimmedText(fullNameInput);
    const username = sanitizeTrimmedText(usernameInput);
    const password = typeof passwordInput === 'string' ? passwordInput : '';

    if (!name || !username || !password) {
        return { ok: false, error: 'Semua kolom pendaftaran wajib diisi.' };
    }

    const users = getUsers();
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
        return { ok: false, error: 'Username sudah terdaftar!' };
    }

    const newUser = { username, password, name, role: 'user' };
    const updatedUsers = [...users, newUser];
    if (!writeJsonRecord(STORAGE_KEYS.USERS, updatedUsers, customStorage)) {
        return { ok: false, error: 'Gagal menyimpan akun baru ke penyimpanan lokal.' };
    }

    const sessionUser = toSessionUser(newUser);
    if (!writeJsonRecord(STORAGE_KEYS.SESSION, sessionUser, customStorage)) {
        writeJsonRecord(STORAGE_KEYS.USERS, users, customStorage);
        return { ok: false, error: 'Gagal menyimpan sesi akun baru ke penyimpanan lokal.' };
    }

    setUsers(updatedUsers);
    setCurrentUser(sessionUser);

    return { ok: true, user: sessionUser };
}

/**
 * Restores an active session from LocalStorage if valid.
 *
 * @param {Storage} [customStorage]
 * @returns {{ user: { username: string, name: string, role: string } | null, corrupted: boolean }}
 */
export function restoreSession(customStorage) {
    const record = readJsonRecord(STORAGE_KEYS.SESSION, customStorage);
    if (record.status === 'empty') {
        setCurrentUser(null);
        return { user: null, corrupted: false };
    }

    if (record.status === 'corrupted') {
        setCurrentUser(null);
        if (record.backupSaved) {
            removeRecord(STORAGE_KEYS.SESSION, customStorage);
        }
        return { user: null, corrupted: true };
    }

    const normalized = normalizeUserRecord(record.value);
    if (!normalized) {
        setCurrentUser(null);
        removeRecord(STORAGE_KEYS.SESSION, customStorage);
        return { user: null, corrupted: true };
    }

    const matchedUser = getUsers().find(
        (u) => u.username.toLowerCase() === normalized.username.toLowerCase()
    );
    if (!matchedUser) {
        setCurrentUser(null);
        removeRecord(STORAGE_KEYS.SESSION, customStorage);
        return { user: null, corrupted: true };
    }

    const sessionUser = toSessionUser(matchedUser);
    const hasLegacyPassword =
        record.value &&
        typeof record.value === 'object' &&
        Object.prototype.hasOwnProperty.call(record.value, 'password');

    if (
        hasLegacyPassword ||
        normalized.username !== sessionUser.username ||
        normalized.name !== sessionUser.name ||
        normalized.role !== sessionUser.role
    ) {
        writeJsonRecord(STORAGE_KEYS.SESSION, sessionUser, customStorage);
    }

    setCurrentUser(sessionUser);
    return { user: sessionUser, corrupted: false };
}

/**
 * Clears the active user session.
 *
 * @param {Storage} [customStorage]
 */
export function logout(customStorage) {
    setCurrentUser(null);
    removeRecord(STORAGE_KEYS.SESSION, customStorage);
}

export function getActiveUser() {
    return getCurrentUser();
}
