import test from 'node:test';
import assert from 'node:assert/strict';

import { MATKUL_LIST, getCourseById } from '../client/js/config/courses.js';
import { escapeHtml, sanitizeTrimmedText } from '../client/js/utils/sanitize.js';
import {
    calculateDaysUntilDeadline,
    getDeadlineIndicator,
    formatLocalDate
} from '../client/js/utils/date.js';
import { STORAGE_KEYS, readRecoverableArray } from '../client/js/services/storage.js';
import {
    initUsers,
    login,
    register,
    restoreSession,
    logout
} from '../client/js/services/authService.js';
import {
    initTasks,
    createTask,
    updateTask,
    deleteTask,
    toggleTaskStatus,
    getVisibleTasks,
    getFilteredTasks,
    getTaskById,
    getTaskStats
} from '../client/js/services/taskService.js';
import {
    setMatkulFilterState,
    setStatusFilterState,
    setSearchKeywordState,
    getFilters,
    resetFiltersState,
    getCurrentUser
} from '../client/js/state/store.js';
import { showToast } from '../client/js/ui/toast.js';

function createMockStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
    };
}

test('1. Courses config has 9 preset courses and fallback', () => {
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

        const todayInd = getDeadlineIndicator('2026-12-18', 'TODO', boundaryUtc, offset);
        assert.equal(todayInd.state, 'today');
        assert.equal(todayInd.label, 'Hari ini!');

        const tomorrowInd = getDeadlineIndicator('2026-12-19', 'TODO', boundaryUtc, offset);
        assert.equal(tomorrowInd.state, 'upcoming');
        assert.equal(tomorrowInd.label, '1 hari lagi');

        const overdueInd = getDeadlineIndicator('2026-12-16', 'IN_PROGRESS', boundaryUtc, offset);
        assert.equal(overdueInd.state, 'overdue');
        assert.equal(overdueInd.label, 'Terlewat 2 hari');

        const doneInd = getDeadlineIndicator('2026-12-10', 'DONE', boundaryUtc, offset);
        assert.equal(doneInd.state, 'done');
        assert.equal(doneInd.label, 'Selesai');
    }
});

test('4. Auth: valid/invalid login, registration, duplicate username, session restore & logout reset', () => {
    const storage = createMockStorage();
    const uInit = initUsers(storage);
    assert.equal(uInit.status, 'seeded');

    const badLogin = login('Admin', 'wrong', storage);
    assert.equal(badLogin.ok, false);

    const okLogin = login('admin', '123', storage);
    assert.equal(okLogin.ok, true);
    assert.equal(okLogin.user.role, 'admin');
    const rawSession = JSON.parse(storage.getItem(STORAGE_KEYS.SESSION));
    assert.equal('password' in rawSession, false);

    const dupReg = register('Another Admin', 'ADMIN', 'pass123', storage);
    assert.equal(dupReg.ok, false);

    const okReg = register('Budi Santoso', 'budi', 'secret', storage);
    assert.equal(okReg.ok, true);
    assert.equal(okReg.user.role, 'user');

    const restored = restoreSession(storage);
    assert.equal(restored.corrupted, false);
    assert.equal(restored.user.username, 'budi');

    setMatkulFilterState('algodat');
    setStatusFilterState('TODO');
    setSearchKeywordState('tree');
    logout(storage);
    resetFiltersState();

    assert.equal(getCurrentUser(), null);
    assert.equal(storage.getItem(STORAGE_KEYS.SESSION), null);
    assert.deepEqual(getFilters(), { matkulId: 'ALL', status: 'ALL', searchKeyword: '' });
});

test('5. CRUD, ownership restrictions, and combined search + filters', () => {
    const storage = createMockStorage();
    initUsers(storage);
    initTasks(storage);

    register('Budi', 'budi', 'pass', storage);

    assert.equal(getVisibleTasks().length, 0);
    assert.equal(getTaskById('task-1'), null);

    assert.equal(updateTask('task-1', { title: 'Hack', matkulId: 'algodat', deadline: '2026-12-20', status: 'TODO' }, storage).ok, false);
    assert.equal(toggleTaskStatus('task-1', storage).ok, false);
    assert.equal(deleteTask('task-1', storage).ok, false);

    const c1 = createTask({
        title: 'Makalah Etika AI',
        matkulId: 'etprof',
        deadline: '2026-12-25',
        status: 'TODO',
        desc: 'Analisis dampak privasi data'
    }, storage);
    assert.equal(c1.ok, true);
    assert.match(c1.task.id, /^task-/);

    const c2 = createTask({
        title: 'Praktikum SQL Join',
        matkulId: 'sbd',
        deadline: '2026-12-26',
        status: 'IN_PROGRESS',
        desc: 'Query relasional'
    }, storage);
    assert.equal(c2.ok, true);
    assert.notEqual(c1.task.id, c2.task.id);

    const filtered = getFilteredTasks({ matkulId: 'etprof', status: 'TODO', searchKeyword: 'privasi' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, c1.task.id);

    const upd = updateTask(c1.task.id, {
        title: 'Makalah Etika AI Revisi',
        matkulId: 'etprof',
        deadline: '2026-12-27',
        status: 'TODO',
        desc: 'Revisi final'
    }, storage);
    assert.equal(upd.ok, true);
    assert.equal(upd.task.title, 'Makalah Etika AI Revisi');

    const tog1 = toggleTaskStatus(c1.task.id, storage);
    assert.equal(tog1.task.status, 'IN_PROGRESS');
    const tog2 = toggleTaskStatus(c1.task.id, storage);
    assert.equal(tog2.task.status, 'DONE');
    const tog3 = toggleTaskStatus(c1.task.id, storage);
    assert.equal(tog3.task.status, 'TODO');

    const stats = getTaskStats();
    assert.equal(stats.total, 2);
    assert.equal(stats.todo, 1);
    assert.equal(stats.inProgress, 1);

    assert.equal(deleteTask(c2.task.id, storage).ok, true);
    assert.equal(getVisibleTasks().length, 1);

    login('Admin', '123', storage);
    assert.equal(getVisibleTasks().length, 3);
    assert.ok(getTaskById('task-1'));
});

test('6. Corrupted LocalStorage handling preserves backup without silent data loss', () => {
    const corruptedRaw = '{not valid json!!!';
    const storage = createMockStorage({
        [STORAGE_KEYS.TASKS]: corruptedRaw,
        [STORAGE_KEYS.SESSION]: '{broken'
    });

    const tInit = initTasks(storage);
    assert.equal(tInit.status, 'corrupted');
    assert.ok(tInit.recoveryWarning);
    assert.equal(storage.getItem(`${STORAGE_KEYS.TASKS}_corrupted_backup`), corruptedRaw);

    const sRestore = restoreSession(storage);
    assert.equal(sRestore.corrupted, true);
    assert.equal(sRestore.user, null);

    const partialRaw = JSON.stringify([
        { id: 'task-legacy-1', title: 'Valid Task', matkulId: 'pbo', deadline: '2026-12-20', status: 'TODO', createdBy: 'Admin' },
        { broken: true }
    ]);
    const partialStorage = createMockStorage({ [STORAGE_KEYS.TASKS]: partialRaw });
    const rec = readRecoverableArray(STORAGE_KEYS.TASKS, (x) => (x && x.id && x.title ? x : null), partialStorage);
    assert.equal(rec.status, 'partial_recovery');
    assert.equal(rec.items.length, 1);
    assert.equal(rec.droppedCount, 1);
    assert.equal(partialStorage.getItem(`${STORAGE_KEYS.TASKS}_corrupted_backup`), partialRaw);
});

test('7. Toast renders user-provided text safely via textContent (no innerHTML XSS)', () => {
    const appended = [];
    const mockContainer = {
        appendChild: (node) => appended.push(node)
    };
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
    assert.equal(appended[0].children[0].tagName, 'SPAN');
    assert.equal(appended[0].children[0].textContent, payload);
});
