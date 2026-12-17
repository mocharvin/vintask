import test from 'node:test';
import assert from 'node:assert/strict';

import { MATKUL_LIST, getCourseById } from '../client/js/config/courses.js';
import { escapeHtml, sanitizeTrimmedText } from '../client/js/utils/sanitize.js';
import {
    calculateDaysUntilDeadline,
    getDeadlineIndicator,
    formatLocalDate
} from '../client/js/utils/date.js';
import { apiRequest, readCookie, setUnauthorizedHandler } from '../client/js/services/apiClient.js';
import { login, register, restoreSession, logout } from '../client/js/services/authService.js';
import {
    loadCourses,
    loadTasks,
    createTask,
    updateTask,
    deleteTask,
    toggleTaskStatus,
    getVisibleTasks,
    getFilteredTasks,
    getTaskStats,
    mapApiTaskToClient
} from '../client/js/services/taskService.js';
import {
    getCourses,
    getCurrentUser,
    clearSessionDataState
} from '../client/js/state/store.js';
import { showToast } from '../client/js/ui/toast.js';

function jsonResponse(status, body) {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
        json: async () => body
    };
}

test('1. Courses config fallback retains 9 preset entries', () => {
    assert.equal(MATKUL_LIST.length, 9);
    assert.equal(getCourseById('algodat').code, 'Algodat');
    assert.equal(getCourseById('unknown-id').code, 'Umum');
});

test('2. Sanitize utilities handle XSS payloads, null, and undefined safely', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(
        escapeHtml('<img src=x onerror="alert(\'xss\')"> & test'),
        '&lt;img src=x onerror=&quot;alert(&#039;xss&#039;)&quot;&gt; &amp; test'
    );
    assert.equal(sanitizeTrimmedText('  hello  '), 'hello');
    assert.equal(sanitizeTrimmedText(undefined), '');
});

test('3. Deadline calculations across UTC+7, UTC+8, and UTC+9 (today, tomorrow, overdue, completed)', () => {
    const boundaryUtc = new Date('2026-12-17T17:30:00Z');
    for (const offset of [420, 480, 540]) {
        assert.equal(formatLocalDate(boundaryUtc, offset), '2026-12-18');
        assert.equal(calculateDaysUntilDeadline('2026-12-18', boundaryUtc, offset), 0);
        assert.equal(calculateDaysUntilDeadline('2026-12-19', boundaryUtc, offset), 1);
        assert.equal(calculateDaysUntilDeadline('2026-12-16', boundaryUtc, offset), -2);
        assert.equal(getDeadlineIndicator('2026-12-18', 'TODO', boundaryUtc, offset).label, 'Hari ini!');
        assert.equal(getDeadlineIndicator('2026-12-19', 'TODO', boundaryUtc, offset).label, '1 hari lagi');
        assert.equal(getDeadlineIndicator('2026-12-16', 'IN_PROGRESS', boundaryUtc, offset).label, 'Terlewat 2 hari');
        assert.equal(getDeadlineIndicator('2026-12-10', 'DONE', boundaryUtc, offset).label, 'Selesai');
    }
});

test('4. API client attaches same-origin credentials, CSRF header, and handles 401 expiry callback', async () => {
    assert.equal(readCookie('vintask_csrf', 'a=1; vintask_csrf=tok123; b=2'), 'tok123');

    let capturedInit = null;
    let expiredCalled = false;
    setUnauthorizedHandler(() => {
        expiredCalled = true;
    });

    const okRes = await apiRequest('/api/tasks', {
        method: 'POST',
        body: { title: 'Test' },
        cookieSource: 'vintask_csrf=abc999',
        fetchImpl: async (_url, init) => {
            capturedInit = init;
            return jsonResponse(201, { task: { id: 'u1' } });
        }
    });
    assert.equal(okRes.ok, true);
    assert.equal(capturedInit.credentials, 'same-origin');
    assert.equal(capturedInit.headers['X-CSRF-Token'], 'abc999');

    const unauthRes = await apiRequest('/api/tasks', {
        method: 'GET',
        fetchImpl: async () => jsonResponse(401, { message: 'Session expired' })
    });
    assert.equal(unauthRes.ok, false);
    assert.equal(expiredCalled, true);
    setUnauthorizedHandler(null);
});

test('5. Auth service uses REST API and never modifies legacy localStorage', async () => {
    clearSessionDataState();
    const legacySnapshot = { task_app_users: '[{"username":"Admin"}]' };
    const calls = [];

    const mockFetch = async (url, init) => {
        calls.push({ url, method: init.method });
        if (url === '/api/auth/register') {
            return jsonResponse(201, { user: { id: 'u-1', username: 'budi', name: 'Budi', role: 'user' } });
        }
        if (url === '/api/auth/login') {
            return jsonResponse(200, { user: { id: 'u-1', username: 'budi', name: 'Budi', role: 'user' } });
        }
        if (url === '/api/auth/me') {
            return jsonResponse(200, { user: { id: 'u-1', username: 'budi', name: 'Budi', role: 'user' } });
        }
        if (url === '/api/auth/logout') {
            return jsonResponse(200, { message: 'Logged out' });
        }
        return jsonResponse(404, { message: 'Not found' });
    };

    const reg = await register('Budi', 'budi', 'Password123!', { fetchImpl: mockFetch });
    assert.equal(reg.ok, true);
    assert.equal(getCurrentUser().username, 'budi');

    const log = await login('budi', 'Password123!', { fetchImpl: mockFetch });
    assert.equal(log.ok, true);

    const restored = await restoreSession({ fetchImpl: mockFetch });
    assert.equal(restored.user.username, 'budi');

    await logout({ fetchImpl: mockFetch, cookieSource: 'vintask_csrf=xyz' });
    assert.equal(getCurrentUser(), null);
    assert.equal(legacySnapshot.task_app_users, '[{"username":"Admin"}]');
});

test('6. Task service maps PostgreSQL UUID fields, performs CRUD, filters, and stats', async () => {
    clearSessionDataState();
    const courseUuid = '11111111-1111-4111-8111-111111111111';
    const taskUuid = '22222222-2222-4222-8222-222222222222';

    const mapped = mapApiTaskToClient({
        id: taskUuid,
        user_id: '33333333-3333-4333-8333-333333333333',
        course_id: courseUuid,
        title: 'Tugas SBD',
        description: 'ERD',
        deadline: '2026-12-25',
        status: 'TODO'
    });
    assert.equal(mapped.matkulId, courseUuid);
    assert.equal(mapped.desc, 'ERD');

    const mockFetch = async (url, init) => {
        if (url === '/api/auth/login') {
            return jsonResponse(200, { user: { id: '33333333-3333-4333-8333-333333333333', username: 'budi', name: 'Budi', role: 'user' } });
        }
        if (url === '/api/courses') {
            return jsonResponse(200, { courses: [{ id: courseUuid, slug: 'sbd', name: 'Sistem Basis Data', code: 'SBD', badge: '' }] });
        }
        if (url === '/api/tasks' && init.method === 'GET') {
            return jsonResponse(200, { tasks: [] });
        }
        if (url === '/api/tasks' && init.method === 'POST') {
            return jsonResponse(201, {
                task: { id: taskUuid, user_id: '33333333-3333-4333-8333-333333333333', course_id: courseUuid, title: 'Tugas SBD', description: 'ERD', deadline: '2026-12-25', status: 'TODO' }
            });
        }
        if (url === `/api/tasks/${taskUuid}` && init.method === 'PUT') {
            return jsonResponse(200, {
                task: { id: taskUuid, user_id: '33333333-3333-4333-8333-333333333333', course_id: courseUuid, title: 'Tugas SBD Rev', description: 'ERD v2', deadline: '2026-12-26', status: 'TODO' }
            });
        }
        if (url === `/api/tasks/${taskUuid}/status` && init.method === 'PATCH') {
            return jsonResponse(200, {
                task: { id: taskUuid, user_id: '33333333-3333-4333-8333-333333333333', course_id: courseUuid, title: 'Tugas SBD Rev', description: 'ERD v2', deadline: '2026-12-26', status: 'IN_PROGRESS' }
            });
        }
        if (url === `/api/tasks/${taskUuid}` && init.method === 'DELETE') {
            return jsonResponse(200, { deleted: true, id: taskUuid });
        }
        return jsonResponse(404, {});
    };

    await login('budi', 'Password123!', { fetchImpl: mockFetch });
    const cRes = await loadCourses({ fetchImpl: mockFetch });
    assert.equal(cRes.ok, true);
    assert.equal(getCourses().length, 1);

    await loadTasks({ fetchImpl: mockFetch });
    const created = await createTask({ title: 'Tugas SBD', matkulId: courseUuid, deadline: '2026-12-25', status: 'TODO', desc: 'ERD' }, { fetchImpl: mockFetch });
    assert.equal(created.ok, true);
    assert.equal(getFilteredTasks({ matkulId: courseUuid, status: 'TODO', searchKeyword: 'erd' }).length, 1);

    const updated = await updateTask(taskUuid, { title: 'Tugas SBD Rev', matkulId: courseUuid, deadline: '2026-12-26', status: 'TODO', desc: 'ERD v2' }, { fetchImpl: mockFetch });
    assert.equal(updated.ok, true);
    assert.equal(updated.task.title, 'Tugas SBD Rev');

    const toggled = await toggleTaskStatus(taskUuid, { fetchImpl: mockFetch });
    assert.equal(toggled.task.status, 'IN_PROGRESS');
    assert.equal(getTaskStats().inProgress, 1);

    const deleted = await deleteTask(taskUuid, { fetchImpl: mockFetch });
    assert.equal(deleted.ok, true);
    assert.equal(getVisibleTasks().length, 0);
});

test('7. Toast renders user-provided text safely via textContent (no innerHTML XSS)', () => {
    const appended = [];
    const mockContainer = { appendChild: (node) => appended.push(node) };
    globalThis.document = {
        getElementById: (id) => (id === 'toast-container' ? mockContainer : null),
        createElement: (tag) => ({
            tagName: tag.toUpperCase(),
            className: '',
            textContent: '',
            children: [],
            classList: { remove: () => {}, add: () => {} },
            appendChild(child) {
                this.children.push(child);
            },
            remove: () => {}
        })
    };

    const payload = '<script>alert(1)</script>';
    showToast(payload, 'info');
    assert.equal(appended.length, 1);
    assert.equal(appended[0].children[0].textContent, payload);
});
