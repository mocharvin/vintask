/**
 * Safe LocalStorage persistence layer with corruption recovery and non-destructive backup.
 *
 * Preserves existing VinTask storage keys:
 * - task_app_users
 * - task_app_tasks
 * - task_app_session
 */

export const STORAGE_KEYS = Object.freeze({
    USERS: 'task_app_users',
    TASKS: 'task_app_tasks',
    SESSION: 'task_app_session'
});

const memoryFallback = new Map();

/**
 * Resolves a storage adapter (browser localStorage or injected/fallback storage).
 * @param {Storage} [customStorage]
 */
function resolveStorage(customStorage) {
    if (customStorage) {
        return customStorage;
    }
    try {
        if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
            return globalThis.localStorage;
        }
    } catch {
        // Access to localStorage can throw SecurityError in restricted contexts
    }
    return {
        getItem: (key) => (memoryFallback.has(key) ? memoryFallback.get(key) : null),
        setItem: (key, value) => memoryFallback.set(key, String(value)),
        removeItem: (key) => memoryFallback.delete(key)
    };
}

/**
 * Preserves raw corrupted data under `<key>_corrupted_backup` so user data
 * is never silently overwritten or lost when recovery runs.
 *
 * @param {string} key
 * @param {string} rawValue
 * @param {Storage} [customStorage]
 */
export function preserveCorruptedBackup(key, rawValue, customStorage) {
    const storage = resolveStorage(customStorage);
    const backupKey = `${key}_corrupted_backup`;
    try {
        if (rawValue !== null && rawValue !== undefined) {
            storage.setItem(backupKey, String(rawValue));
            return { ok: true, backupKey };
        }
        return { ok: false, backupKey };
    } catch {
        return { ok: false, backupKey };
    }
}

/**
 * Reads and parses JSON from LocalStorage safely without throwing.
 *
 * @param {string} key
 * @param {Storage} [customStorage]
 * @returns {{ status: 'empty' | 'ok' | 'corrupted', raw: string | null, value: unknown, backupKey: string | null, backupSaved: boolean }}
 */
export function readJsonRecord(key, customStorage) {
    const storage = resolveStorage(customStorage);
    let raw = null;

    try {
        raw = storage.getItem(key);
    } catch {
        return { status: 'corrupted', raw: null, value: null, backupKey: null, backupSaved: false };
    }

    if (raw === null) {
        return { status: 'empty', raw: null, value: null, backupKey: null, backupSaved: false };
    }

    if (raw.trim() === '') {
        const backup = preserveCorruptedBackup(key, raw, storage);
        return { status: 'corrupted', raw, value: null, backupKey: backup.backupKey, backupSaved: backup.ok };
    }

    try {
        const parsed = JSON.parse(raw);
        return { status: 'ok', raw, value: parsed, backupKey: null, backupSaved: false };
    } catch {
        const backup = preserveCorruptedBackup(key, raw, storage);
        return { status: 'corrupted', raw, value: null, backupKey: backup.backupKey, backupSaved: backup.ok };
    }
}

/**
 * Reads an array collection from LocalStorage and salvages valid items if some entries are malformed.
 * If malformed items or non-array data are encountered, backs up the original raw payload first.
 *
 * @template T
 * @param {string} key
 * @param {(item: unknown) => T | null} sanitizeItem - Returns normalized item or null if unrecoverable.
 * @param {Storage} [customStorage]
 * @returns {{
 *   status: 'empty' | 'ok' | 'partial_recovery' | 'corrupted',
 *   items: T[],
 *   droppedCount: number,
 *   backupKey: string | null
 * }}
 */
export function readRecoverableArray(key, sanitizeItem, customStorage) {
    const storage = resolveStorage(customStorage);
    const record = readJsonRecord(key, storage);

    if (record.status === 'empty') {
        return { status: 'empty', items: [], droppedCount: 0, backupKey: null, backupSaved: false };
    }

    if (record.status === 'corrupted') {
        return {
            status: 'corrupted',
            items: [],
            droppedCount: 0,
            backupKey: record.backupKey,
            backupSaved: record.backupSaved
        };
    }

    if (!Array.isArray(record.value)) {
        const backup = preserveCorruptedBackup(key, record.raw, storage);
        return {
            status: 'corrupted',
            items: [],
            droppedCount: 1,
            backupKey: backup.backupKey,
            backupSaved: backup.ok
        };
    }

    const validItems = [];
    let droppedCount = 0;

    for (const rawItem of record.value) {
        const clean = sanitizeItem(rawItem);
        if (clean !== null) {
            validItems.push(clean);
        } else {
            droppedCount += 1;
        }
    }

    if (droppedCount > 0) {
        const backup = preserveCorruptedBackup(key, record.raw, storage);
        return {
            status: 'partial_recovery',
            items: validItems,
            droppedCount,
            backupKey: backup.backupKey,
            backupSaved: backup.ok
        };
    }

    return {
        status: 'ok',
        items: validItems,
        droppedCount: 0,
        backupKey: null,
        backupSaved: false
    };
}

/**
 * Serializes and writes a value to LocalStorage safely.
 *
 * @param {string} key
 * @param {unknown} value
 * @param {Storage} [customStorage]
 * @returns {boolean}
 */
export function writeJsonRecord(key, value, customStorage) {
    const storage = resolveStorage(customStorage);
    try {
        storage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

/**
 * Removes a key from LocalStorage safely.
 *
 * @param {string} key
 * @param {Storage} [customStorage]
 * @returns {boolean}
 */
export function removeRecord(key, customStorage) {
    const storage = resolveStorage(customStorage);
    try {
        storage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}
