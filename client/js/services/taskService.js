/**
 * Client-side Task Service (Phase 1).
 *
 * Provides CRUD operations, filtering, statistics, and temporary client-side
 * ownership safeguards. Server-side authorization will replace these checks
 * in Phase 2/3.
 */

import {
    STORAGE_KEYS,
    readRecoverableArray,
    writeJsonRecord
} from './storage.js';
import { getTasks, setTasks, getCurrentUser } from '../state/store.js';
import { addCalendarDaysFormatted, formatLocalDate } from '../utils/date.js';
import { sanitizeTrimmedText } from '../utils/sanitize.js';

const VALID_STATUSES = new Set(['TODO', 'IN_PROGRESS', 'DONE']);

/**
 * Generates a collision-resistant task ID while preserving compatibility
 * with existing `task-*` IDs.
 *
 * @returns {string}
 */
export function generateTaskId() {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
        return `task-${globalThis.crypto.randomUUID()}`;
    }
    const randomPart = Math.random().toString(36).slice(2, 10);
    return `task-${Date.now()}-${randomPart}`;
}

/**
 * Normalizes a raw task record from LocalStorage.
 * @param {unknown} raw
 */
export function normalizeTaskRecord(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const id = sanitizeTrimmedText(raw.id);
    const title = sanitizeTrimmedText(raw.title);
    const matkulId = sanitizeTrimmedText(raw.matkulId) || 'algodat';
    const deadline = sanitizeTrimmedText(raw.deadline);
    const desc = typeof raw.desc === 'string' ? raw.desc : '';
    const status = VALID_STATUSES.has(raw.status) ? raw.status : 'TODO';
    const createdBy = sanitizeTrimmedText(raw.createdBy) || 'Admin';

    if (!id || !title || !deadline) {
        return null;
    }

    return { id, title, matkulId, deadline, desc, status, createdBy };
}

/**
 * Initializes tasks from LocalStorage, seeding sample tasks only when empty.
 *
 * @param {Storage} [customStorage]
 * @returns {{ status: string, recoveryWarning: string | null }}
 */
export function initTasks(customStorage) {
    const result = readRecoverableArray(STORAGE_KEYS.TASKS, normalizeTaskRecord, customStorage);

    if (result.status === 'empty') {
        const today = new Date();
        const seeded = [
            {
                id: 'task-1',
                title: 'Tugas 1: Binary Search Tree',
                matkulId: 'algodat',
                deadline: addCalendarDaysFormatted(today, 5),
                desc: 'Implementasi pohon pencarian biner dalam bahasa Python.',
                status: 'IN_PROGRESS',
                createdBy: 'Admin'
            },
            {
                id: 'task-2',
                title: 'Desain Wireframe UI Dashboard',
                matkulId: 'imk',
                deadline: formatLocalDate(today),
                desc: 'Membuat prototipe low-fidelity menggunakan Figma.',
                status: 'TODO',
                createdBy: 'Admin'
            }
        ];
        setTasks(seeded);
        writeJsonRecord(STORAGE_KEYS.TASKS, seeded, customStorage);
        return { status: 'seeded', recoveryWarning: null };
    }

    if (result.status === 'corrupted') {
        setTasks([]);
        return {
            status: 'corrupted',
            recoveryWarning: `Data tugas di penyimpanan lokal rusak dan telah dicadangkan ke ${result.backupKey}.`
        };
    }

    setTasks(result.items);

    if (result.status === 'partial_recovery') {
        if (result.backupSaved) {
            writeJsonRecord(STORAGE_KEYS.TASKS, result.items, customStorage);
            return {
                status: 'partial_recovery',
                recoveryWarning: `${result.droppedCount} data tugas tidak valid dilewati (cadangan: ${result.backupKey}).`
            };
        }
        return {
            status: 'partial_recovery',
            recoveryWarning: `${result.droppedCount} data tugas tidak valid dilewati di memori; penyimpanan asli tidak ditimpa karena cadangan gagal.`
        };
    }

    return { status: 'ok', recoveryWarning: null };
}

/**
 * Temporary client-side ownership check.
 * Admin has access to all tasks; regular users only to tasks they created.
 *
 * @param {{ createdBy?: string }} task
 * @param {{ username: string, role: string } | null} [user]
 * @returns {boolean}
 */
export function canAccessTask(task, user = getCurrentUser()) {
    if (!task || !user) {
        return false;
    }
    if (user.role === 'admin') {
        return true;
    }
    return task.createdBy === user.username;
}

/**
 * Returns tasks visible to the specified user.
 * @param {{ username: string, role: string } | null} [user]
 */
export function getVisibleTasks(user = getCurrentUser()) {
    const allTasks = getTasks();
    if (!user) {
        return [];
    }
    if (user.role === 'admin') {
        return allTasks;
    }
    return allTasks.filter((task) => task.createdBy === user.username);
}

/**
 * Filters visible tasks by course, status, and search keyword.
 *
 * @param {{ matkulId?: string, status?: string, searchKeyword?: string }} filters
 * @param {{ username: string, role: string } | null} [user]
 */
export function getFilteredTasks(filters = {}, user = getCurrentUser()) {
    const visible = getVisibleTasks(user);
    const matkulId = filters.matkulId || 'ALL';
    const status = filters.status || 'ALL';
    const keyword = sanitizeTrimmedText(filters.searchKeyword).toLowerCase();

    return visible.filter((task) => {
        const matchMatkul = matkulId === 'ALL' || task.matkulId === matkulId;
        const matchStatus = status === 'ALL' || task.status === status;
        const matchSearch =
            !keyword ||
            task.title.toLowerCase().includes(keyword) ||
            (task.desc && task.desc.toLowerCase().includes(keyword));
        return matchMatkul && matchStatus && matchSearch;
    });
}

/**
 * Computes dashboard summary counts for the current user's visible tasks.
 * @param {{ username: string, role: string } | null} [user]
 */
export function getTaskStats(user = getCurrentUser()) {
    const visible = getVisibleTasks(user);
    return {
        total: visible.length,
        todo: visible.filter((t) => t.status === 'TODO').length,
        inProgress: visible.filter((t) => t.status === 'IN_PROGRESS').length,
        done: visible.filter((t) => t.status === 'DONE').length
    };
}

/**
 * Finds a single task by ID if the current user is authorized to access it.
 * @param {string} taskId
 * @param {{ username: string, role: string } | null} [user]
 */
export function getTaskById(taskId, user = getCurrentUser()) {
    const task = getTasks().find((t) => t.id === taskId);
    if (!task || !canAccessTask(task, user)) {
        return null;
    }
    return task;
}

/**
 * Creates a new task for the active user.
 *
 * @param {{ title: string, matkulId: string, deadline: string, status: string, desc?: string }} payload
 * @param {Storage} [customStorage]
 */
export function createTask(payload, customStorage) {
    const user = getCurrentUser();
    if (!user) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const title = sanitizeTrimmedText(payload.title);
    const matkulId = sanitizeTrimmedText(payload.matkulId);
    const deadline = sanitizeTrimmedText(payload.deadline);
    const status = VALID_STATUSES.has(payload.status) ? payload.status : 'TODO';
    const desc = sanitizeTrimmedText(payload.desc);

    if (!title || !matkulId || !deadline) {
        return { ok: false, error: 'Judul, mata kuliah, dan deadline wajib diisi.' };
    }

    const newTask = {
        id: generateTaskId(),
        title,
        matkulId,
        deadline,
        status,
        desc,
        createdBy: user.username
    };

    const updated = [newTask, ...getTasks()];
    if (!writeJsonRecord(STORAGE_KEYS.TASKS, updated, customStorage)) {
        return { ok: false, error: 'Gagal menyimpan tugas baru ke penyimpanan lokal.' };
    }
    setTasks(updated);

    return { ok: true, task: newTask };
}

/**
 * Updates an existing task after verifying ownership.
 *
 * @param {string} taskId
 * @param {{ title: string, matkulId: string, deadline: string, status: string, desc?: string }} payload
 * @param {Storage} [customStorage]
 */
export function updateTask(taskId, payload, customStorage) {
    const user = getCurrentUser();
    if (!user) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const allTasks = getTasks();
    const index = allTasks.findIndex((t) => t.id === taskId);
    if (index === -1) {
        return { ok: false, error: 'Tugas tidak ditemukan.' };
    }

    const existing = allTasks[index];
    if (!canAccessTask(existing, user)) {
        return { ok: false, error: 'Anda tidak memiliki izin untuk mengubah tugas ini.' };
    }

    const title = sanitizeTrimmedText(payload.title);
    const matkulId = sanitizeTrimmedText(payload.matkulId);
    const deadline = sanitizeTrimmedText(payload.deadline);
    const status = VALID_STATUSES.has(payload.status) ? payload.status : existing.status;
    const desc = sanitizeTrimmedText(payload.desc);

    if (!title || !matkulId || !deadline) {
        return { ok: false, error: 'Judul, mata kuliah, dan deadline wajib diisi.' };
    }

    const updatedTask = {
        ...existing,
        title,
        matkulId,
        deadline,
        status,
        desc
    };

    const updated = [...allTasks];
    updated[index] = updatedTask;
    if (!writeJsonRecord(STORAGE_KEYS.TASKS, updated, customStorage)) {
        return { ok: false, error: 'Gagal menyimpan perubahan tugas ke penyimpanan lokal.' };
    }
    setTasks(updated);

    return { ok: true, task: updatedTask };
}

/**
 * Deletes a task after verifying ownership.
 *
 * @param {string} taskId
 * @param {Storage} [customStorage]
 */
export function deleteTask(taskId, customStorage) {
    const user = getCurrentUser();
    if (!user) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const allTasks = getTasks();
    const target = allTasks.find((t) => t.id === taskId);
    if (!target) {
        return { ok: false, error: 'Tugas tidak ditemukan.' };
    }

    if (!canAccessTask(target, user)) {
        return { ok: false, error: 'Anda tidak memiliki izin untuk menghapus tugas ini.' };
    }

    const updated = allTasks.filter((t) => t.id !== taskId);
    if (!writeJsonRecord(STORAGE_KEYS.TASKS, updated, customStorage)) {
        return { ok: false, error: 'Gagal menghapus tugas dari penyimpanan lokal.' };
    }
    setTasks(updated);

    return { ok: true };
}

/**
 * Cycles task status: TODO -> IN_PROGRESS -> DONE -> TODO.
 *
 * @param {string} taskId
 * @param {Storage} [customStorage]
 */
export function toggleTaskStatus(taskId, customStorage) {
    const user = getCurrentUser();
    if (!user) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const allTasks = getTasks();
    const index = allTasks.findIndex((t) => t.id === taskId);
    if (index === -1) {
        return { ok: false, error: 'Tugas tidak ditemukan.' };
    }

    const existing = allTasks[index];
    if (!canAccessTask(existing, user)) {
        return { ok: false, error: 'Anda tidak memiliki izin untuk mengubah status tugas ini.' };
    }

    let nextStatus = 'DONE';
    if (existing.status === 'DONE') {
        nextStatus = 'TODO';
    } else if (existing.status === 'TODO') {
        nextStatus = 'IN_PROGRESS';
    }

    const updatedTask = { ...existing, status: nextStatus };
    const updated = [...allTasks];
    updated[index] = updatedTask;
    if (!writeJsonRecord(STORAGE_KEYS.TASKS, updated, customStorage)) {
        return { ok: false, error: 'Gagal menyimpan perubahan status tugas ke penyimpanan lokal.' };
    }
    setTasks(updated);

    return { ok: true, task: updatedTask };
}
