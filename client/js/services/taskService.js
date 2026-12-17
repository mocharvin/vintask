/**
 * Server-backed Task & Course Service (v0.5.0).
 * Maps PostgreSQL REST API fields (`course_id`, `description`, `user_id`)
 * to existing frontend state shape (`matkulId`, `desc`, `userId`).
 */

import { apiRequest } from './apiClient.js';
import { getTasks, setTasks, setCourses, getCurrentUser } from '../state/store.js';
import { sanitizeTrimmedText } from '../utils/sanitize.js';

const VALID_STATUSES = new Set(['TODO', 'IN_PROGRESS', 'DONE']);

/**
 * Maps a backend API task record to the frontend task shape.
 * @param {Record<string, any>} row
 */
export function mapApiTaskToClient(row) {
    return {
        id: row.id,
        userId: row.user_id,
        matkulId: row.course_id,
        title: row.title,
        desc: row.description || '',
        deadline: row.deadline,
        status: VALID_STATUSES.has(row.status) ? row.status : 'TODO',
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

export async function loadCourses(requestOptions = {}) {
    const res = await apiRequest('/api/courses', {
        ...requestOptions,
        method: 'GET'
    });

    if (!res.ok || !Array.isArray(res.data?.courses)) {
        return { ok: false, error: res.error || 'Gagal memuat daftar mata kuliah.' };
    }

    setCourses(res.data.courses);
    return { ok: true, courses: res.data.courses };
}

export async function loadTasks(requestOptions = {}) {
    const res = await apiRequest('/api/tasks', {
        ...requestOptions,
        method: 'GET'
    });

    if (!res.ok || !Array.isArray(res.data?.tasks)) {
        return { ok: false, error: res.error || 'Gagal memuat daftar tugas.' };
    }

    const mapped = res.data.tasks.map(mapApiTaskToClient);
    setTasks(mapped);
    return { ok: true, tasks: mapped };
}

export function getVisibleTasks() {
    return getTasks();
}

export function getFilteredTasks(filters = {}) {
    const visible = getVisibleTasks();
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

export function getTaskStats() {
    const visible = getVisibleTasks();
    return {
        total: visible.length,
        todo: visible.filter((t) => t.status === 'TODO').length,
        inProgress: visible.filter((t) => t.status === 'IN_PROGRESS').length,
        done: visible.filter((t) => t.status === 'DONE').length
    };
}

export function getTaskById(taskId) {
    return getTasks().find((t) => t.id === taskId) || null;
}

export async function createTask(payload, requestOptions = {}) {
    if (!getCurrentUser()) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const title = sanitizeTrimmedText(payload.title);
    const courseId = sanitizeTrimmedText(payload.matkulId || payload.courseId);
    const deadline = sanitizeTrimmedText(payload.deadline);
    const status = VALID_STATUSES.has(payload.status) ? payload.status : 'TODO';
    const description = sanitizeTrimmedText(payload.desc ?? payload.description);

    if (!title || !courseId || !deadline) {
        return { ok: false, error: 'Judul, mata kuliah, dan deadline wajib diisi.' };
    }

    const res = await apiRequest('/api/tasks', {
        ...requestOptions,
        method: 'POST',
        body: { title, courseId, deadline, status, description }
    });

    if (!res.ok || !res.data?.task) {
        return { ok: false, error: res.error || 'Gagal menyimpan tugas baru.' };
    }

    const created = mapApiTaskToClient(res.data.task);
    setTasks([created, ...getTasks()]);
    return { ok: true, task: created };
}

export async function updateTask(taskId, payload, requestOptions = {}) {
    if (!getCurrentUser()) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const title = sanitizeTrimmedText(payload.title);
    const courseId = sanitizeTrimmedText(payload.matkulId || payload.courseId);
    const deadline = sanitizeTrimmedText(payload.deadline);
    const status = VALID_STATUSES.has(payload.status) ? payload.status : 'TODO';
    const description = sanitizeTrimmedText(payload.desc ?? payload.description);

    if (!title || !courseId || !deadline) {
        return { ok: false, error: 'Judul, mata kuliah, dan deadline wajib diisi.' };
    }

    const res = await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}`, {
        ...requestOptions,
        method: 'PUT',
        body: { title, courseId, deadline, status, description }
    });

    if (!res.ok || !res.data?.task) {
        return { ok: false, error: res.error || 'Gagal memperbarui tugas.' };
    }

    const updatedTask = mapApiTaskToClient(res.data.task);
    setTasks(getTasks().map((t) => (t.id === taskId ? updatedTask : t)));
    return { ok: true, task: updatedTask };
}

export async function deleteTask(taskId, requestOptions = {}) {
    if (!getCurrentUser()) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const res = await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}`, {
        ...requestOptions,
        method: 'DELETE'
    });

    if (!res.ok) {
        return { ok: false, error: res.error || 'Gagal menghapus tugas.' };
    }

    setTasks(getTasks().filter((t) => t.id !== taskId));
    return { ok: true };
}

export async function toggleTaskStatus(taskId, requestOptions = {}) {
    if (!getCurrentUser()) {
        return { ok: false, error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const existing = getTaskById(taskId);
    if (!existing) {
        return { ok: false, error: 'Tugas tidak ditemukan.' };
    }

    let nextStatus = 'DONE';
    if (existing.status === 'DONE') {
        nextStatus = 'TODO';
    } else if (existing.status === 'TODO') {
        nextStatus = 'IN_PROGRESS';
    }

    const res = await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}/status`, {
        ...requestOptions,
        method: 'PATCH',
        body: { status: nextStatus }
    });

    if (!res.ok || !res.data?.task) {
        return { ok: false, error: res.error || 'Gagal mengubah status tugas.' };
    }

    const updatedTask = mapApiTaskToClient(res.data.task);
    setTasks(getTasks().map((t) => (t.id === taskId ? updatedTask : t)));
    return { ok: true, task: updatedTask };
}
