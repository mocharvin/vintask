/**
 * Centralized Fetch API client for VinTask (same-origin cookies + double-submit CSRF).
 */

const CSRF_COOKIE_NAME = 'vintask_csrf';
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let unauthorizedHandler = null;

/**
 * Registers a callback invoked when a protected API request returns 401 Unauthorized.
 * @param {(() => void) | null} handler
 */
export function setUnauthorizedHandler(handler) {
    unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

/**
 * Reads a cookie value by name from `document.cookie` (or provided cookie string).
 * @param {string} name
 * @param {string} [cookieSource]
 */
export function readCookie(name, cookieSource) {
    const raw =
        typeof cookieSource === 'string'
            ? cookieSource
            : typeof globalThis !== 'undefined' && globalThis.document
                ? globalThis.document.cookie || ''
                : '';

    if (!raw) {
        return '';
    }

    for (const part of raw.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) {
            continue;
        }
        const key = part.slice(0, idx).trim();
        if (key === name) {
            const val = part.slice(idx + 1).trim();
            try {
                return decodeURIComponent(val);
            } catch {
                return val;
            }
        }
    }
    return '';
}

/**
 * Sends a same-origin JSON request to the VinTask REST API.
 *
 * @param {string} path - Relative API path (e.g. '/api/tasks')
 * @param {{
 *   method?: string,
 *   body?: unknown,
 *   notifyUnauthorized?: boolean,
 *   fetchImpl?: typeof fetch,
 *   cookieSource?: string
 * }} [options]
 * @returns {Promise<{ ok: boolean, status: number, data: any, error: string | null }>}
 */
export async function apiRequest(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const notifyUnauthorized = options.notifyUnauthorized !== false;
    const fetchFn = options.fetchImpl || globalThis.fetch;

    const headers = {
        Accept: 'application/json'
    };

    if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    if (STATE_CHANGING_METHODS.has(method)) {
        const csrfToken = readCookie(CSRF_COOKIE_NAME, options.cookieSource);
        if (csrfToken) {
            headers['X-CSRF-Token'] = csrfToken;
        }
    }

    try {
        const response = await fetchFn(path, {
            method,
            credentials: 'same-origin',
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined
        });

        let payload = null;
        const contentType = response.headers?.get?.('content-type') || '';
        if (contentType.includes('application/json')) {
            try {
                payload = await response.json();
            } catch {
                payload = null;
            }
        }

        if (response.status === 401 && notifyUnauthorized && unauthorizedHandler) {
            unauthorizedHandler();
        }

        if (!response.ok) {
            return {
                ok: false,
                status: response.status,
                data: payload,
                error: (payload && payload.message) || `Permintaan gagal (HTTP ${response.status}).`
            };
        }

        return {
            ok: true,
            status: response.status,
            data: payload,
            error: null
        };
    } catch {
        return {
            ok: false,
            status: 0,
            data: null,
            error: 'Tidak dapat terhubung ke server. Periksa koneksi atau status backend.'
        };
    }
}
