/**
 * Server-backed Authentication Service (v0.5.0).
 *
 * Uses HttpOnly session cookies via `/api/auth/*` endpoints.
 * Never reads, imports, or deletes legacy localStorage credentials.
 */

import { apiRequest } from './apiClient.js';
import { getCurrentUser, setCurrentUser, clearSessionDataState } from '../state/store.js';
import { sanitizeTrimmedText } from '../utils/sanitize.js';

export async function login(usernameInput, passwordInput, requestOptions = {}) {
    const username = sanitizeTrimmedText(usernameInput);
    const password = typeof passwordInput === 'string' ? passwordInput : '';

    if (!username || !password) {
        return { ok: false, error: 'Username dan password wajib diisi.' };
    }

    const res = await apiRequest('/api/auth/login', {
        ...requestOptions,
        method: 'POST',
        body: { username, password },
        notifyUnauthorized: false
    });

    if (!res.ok || !res.data?.user) {
        return { ok: false, error: res.error || 'Username atau password salah!' };
    }

    setCurrentUser(res.data.user);
    return { ok: true, user: res.data.user };
}

export async function register(fullNameInput, usernameInput, passwordInput, requestOptions = {}) {
    const name = sanitizeTrimmedText(fullNameInput);
    const username = sanitizeTrimmedText(usernameInput);
    const password = typeof passwordInput === 'string' ? passwordInput : '';

    if (!name || !username || !password) {
        return { ok: false, error: 'Semua kolom pendaftaran wajib diisi.' };
    }

    const res = await apiRequest('/api/auth/register', {
        ...requestOptions,
        method: 'POST',
        body: { name, username, password },
        notifyUnauthorized: false
    });

    if (!res.ok || !res.data?.user) {
        return { ok: false, error: res.error || 'Pendaftaran gagal.' };
    }

    setCurrentUser(res.data.user);
    return { ok: true, user: res.data.user };
}

export async function restoreSession(requestOptions = {}) {
    const res = await apiRequest('/api/auth/me', {
        ...requestOptions,
        method: 'GET',
        notifyUnauthorized: false
    });

    if (!res.ok || !res.data?.user) {
        setCurrentUser(null);
        return { user: null };
    }

    setCurrentUser(res.data.user);
    return { user: res.data.user };
}

export async function logout(requestOptions = {}) {
    await apiRequest('/api/auth/logout', {
        ...requestOptions,
        method: 'POST',
        notifyUnauthorized: false
    });
    clearSessionDataState();
    return { ok: true };
}

export function getActiveUser() {
    return getCurrentUser();
}
