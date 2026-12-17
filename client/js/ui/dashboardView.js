/**
 * Dashboard UI View: sidebar course navigation, summary stats, search/status filters,
 * and task card grid with async actions and event delegation.
 */

import {
    getCourses,
    findStoreCourseById,
    getCurrentUser,
    getFilters,
    setMatkulFilterState,
    setStatusFilterState,
    setSearchKeywordState,
    resetFiltersState
} from '../state/store.js';
import {
    getVisibleTasks,
    getFilteredTasks,
    getTaskStats,
    deleteTask,
    toggleTaskStatus
} from '../services/taskService.js';
import { getDeadlineIndicator } from '../utils/date.js';
import { escapeHtml } from '../utils/sanitize.js';
import { showToast } from './toast.js';
import { openTaskModal, closeTaskModal, populateMatkulDropdown } from './modalView.js';

const NAV_ACTIVE_CLASS = 'w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition-all bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 font-semibold';
const NAV_INACTIVE_CLASS = 'w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition-all text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent';

const STATUS_ACTIVE_CLASS = 'px-3 py-1.5 rounded-lg text-xs font-medium transition-all bg-indigo-600 text-white shadow-sm';
const STATUS_INACTIVE_CLASS = 'px-3 py-1.5 rounded-lg text-xs font-medium transition-all text-slate-400 hover:text-white hover:bg-slate-800';

const inFlightTaskActions = new Set();

function refreshIcons() {
    if (typeof globalThis !== 'undefined' && globalThis.lucide && typeof globalThis.lucide.createIcons === 'function') {
        globalThis.lucide.createIcons();
    }
}

export function renderMatkulNav() {
    const nav = document.getElementById('matkul-nav');
    const countAllEl = document.getElementById('count-all-matkul');
    const courses = getCourses();

    if (countAllEl) {
        countAllEl.textContent = String(courses.length);
    }

    if (!nav) {
        return;
    }

    let html = `
        <button type="button" data-matkul-id="ALL" id="nav-matkul-ALL" class="${NAV_ACTIVE_CLASS}">
            <span class="flex items-center gap-2">
                <i data-lucide="layers" class="w-4 h-4 text-indigo-400"></i>
                <span>Semua Mata Kuliah</span>
            </span>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/30" id="badge-count-all">0</span>
        </button>
    `;

    courses.forEach((m) => {
        const safeId = escapeHtml(m.id);
        html += `
            <button type="button" data-matkul-id="${safeId}" id="nav-matkul-${safeId}" class="${NAV_INACTIVE_CLASS}">
                <span class="truncate pr-2">${escapeHtml(m.name)} (${escapeHtml(m.code)})</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 font-mono" id="badge-count-${safeId}">0</span>
            </button>
        `;
    });

    nav.innerHTML = html;
    populateMatkulDropdown();
    refreshIcons();
}

export function syncFilterControlsUI() {
    const { matkulId, status, searchKeyword } = getFilters();

    document.querySelectorAll('#matkul-nav button').forEach((btn) => {
        btn.className = btn.dataset.matkulId === matkulId ? NAV_ACTIVE_CLASS : NAV_INACTIVE_CLASS;
    });

    const titleEl = document.getElementById('current-filter-title');
    if (titleEl) {
        if (matkulId === 'ALL') {
            titleEl.textContent = 'Semua Tugas';
        } else {
            const matkul = findStoreCourseById(matkulId);
            titleEl.textContent = matkul ? matkul.name : 'Mata Kuliah';
        }
    }

    ['ALL', 'TODO', 'IN_PROGRESS', 'DONE'].forEach((s) => {
        const btn = document.getElementById(`filter-status-${s}`);
        if (btn) {
            btn.className = s === status ? STATUS_ACTIVE_CLASS : STATUS_INACTIVE_CLASS;
        }
    });

    const searchInput = document.getElementById('search-input');
    if (searchInput && searchInput.value !== searchKeyword) {
        searchInput.value = searchKeyword;
    }
}

function buildDeadlineBadgeHtml(task) {
    const indicator = getDeadlineIndicator(task.deadline, task.status);
    if (indicator.state === 'done') {
        return '<span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Selesai</span>';
    }
    if (indicator.state === 'overdue') {
        return `<span class="text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 font-semibold">${escapeHtml(indicator.label)}</span>`;
    }
    if (indicator.state === 'today') {
        return '<span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold animate-pulse">Hari ini!</span>';
    }
    return `<span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">${escapeHtml(indicator.label)}</span>`;
}

function buildStatusBadgeHtml(status) {
    if (status === 'TODO') {
        return '<span class="w-2.5 h-2.5 rounded-full bg-amber-400" title="Belum Dikerjakan"></span>';
    }
    if (status === 'IN_PROGRESS') {
        return '<span class="w-2.5 h-2.5 rounded-full bg-blue-400" title="Sedang Dikerjakan"></span>';
    }
    return '<span class="w-2.5 h-2.5 rounded-full bg-emerald-400" title="Selesai"></span>';
}

export function renderTasks() {
    const container = document.getElementById('tasks-container');
    const emptyState = document.getElementById('empty-state');
    if (!container || !emptyState) {
        return;
    }

    const visibleTasks = getVisibleTasks();
    const filtered = getFilteredTasks(getFilters());
    const stats = getTaskStats();
    const courses = getCourses();

    document.getElementById('stat-total').textContent = String(stats.total);
    document.getElementById('stat-pending').textContent = String(stats.todo);
    document.getElementById('stat-inprogress').textContent = String(stats.inProgress);
    document.getElementById('stat-completed').textContent = String(stats.done);

    const badgeAll = document.getElementById('badge-count-all');
    if (badgeAll) {
        badgeAll.textContent = String(stats.total);
    }

    courses.forEach((m) => {
        const count = visibleTasks.filter((t) => t.matkulId === m.id).length;
        const badgeEl = document.getElementById(`badge-count-${m.id}`);
        if (badgeEl) {
            badgeEl.textContent = String(count);
        }
    });

    if (filtered.length === 0) {
        container.innerHTML = '';
        emptyState.classList.remove('hidden');
        emptyState.classList.add('flex');
        return;
    }

    emptyState.classList.add('hidden');
    emptyState.classList.remove('flex');

    container.innerHTML = filtered.map((task) => {
        const matkul = findStoreCourseById(task.matkulId);
        const deadlineBadge = buildDeadlineBadgeHtml(task);
        const statusBadge = buildStatusBadgeHtml(task.status);
        const safeId = escapeHtml(task.id);

        return `
            <div class="glass-card rounded-2xl p-4 flex flex-col justify-between hover:border-indigo-500/40 transition-all duration-300 group">
                <div>
                    <div class="flex items-center justify-between gap-2 mb-3">
                        <span class="text-[10px] font-semibold px-2.5 py-1 rounded-lg border ${matkul.badge}">
                            ${escapeHtml(matkul.code)}
                        </span>
                        <div class="flex items-center gap-1.5">
                            ${deadlineBadge}
                            ${statusBadge}
                        </div>
                    </div>

                    <h3 class="text-sm font-semibold text-slate-100 group-hover:text-indigo-300 transition-colors line-clamp-2 ${task.status === 'DONE' ? 'line-through text-slate-400' : ''}">
                        ${escapeHtml(task.title)}
                    </h3>
                    <p class="text-xs text-slate-400 mt-2 line-clamp-3 leading-relaxed">
                        ${escapeHtml(task.desc || 'Tidak ada deskripsi tambahan.')}
                    </p>
                </div>

                <div class="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <div class="flex items-center gap-1 text-[11px] text-slate-500">
                        <i data-lucide="calendar" class="w-3.5 h-3.5"></i>
                        <span>${escapeHtml(task.deadline)}</span>
                    </div>

                    <div class="flex items-center gap-1">
                        <button type="button" data-action="toggle" data-task-id="${safeId}" title="Ubah Status" class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-indigo-400 transition-all">
                            <i data-lucide="${task.status === 'DONE' ? 'rotate-ccw' : 'check-circle'}" class="w-4 h-4"></i>
                        </button>
                        <button type="button" data-action="edit" data-task-id="${safeId}" title="Edit Tugas" class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-amber-400 transition-all">
                            <i data-lucide="edit-3" class="w-4 h-4"></i>
                        </button>
                        <button type="button" data-action="delete" data-task-id="${safeId}" title="Hapus Tugas" class="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-red-400 transition-all">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    refreshIcons();
}

export function showAppScreen() {
    const authScreen = document.getElementById('auth-screen');
    const appScreen = document.getElementById('app-screen');
    const user = getCurrentUser();

    if (!user) {
        return;
    }

    if (authScreen) {
        authScreen.classList.add('hidden');
    }
    if (appScreen) {
        appScreen.classList.remove('hidden');
    }

    const nameDisplay = document.getElementById('user-name-display');
    const avatarDisplay = document.getElementById('user-avatar');
    const badge = document.getElementById('user-role-badge');

    if (nameDisplay) {
        nameDisplay.textContent = user.name;
    }
    if (avatarDisplay) {
        avatarDisplay.textContent = user.name.charAt(0).toUpperCase();
    }
    if (badge) {
        if (user.role === 'admin') {
            badge.textContent = 'Admin (Akses Luas)';
            badge.className = 'px-1.5 py-0.5 rounded text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold';
        } else {
            badge.textContent = 'Mahasiswa';
            badge.className = 'px-1.5 py-0.5 rounded text-[10px] bg-slate-700 text-slate-300';
        }
    }

    renderMatkulNav();
    syncFilterControlsUI();
    renderTasks();
}

export function resetDashboardUIState() {
    resetFiltersState();
    closeTaskModal();
    syncFilterControlsUI();
}

/**
 * Binds event listeners for dashboard controls using event delegation.
 * @param {{ onLogout: () => Promise<void> | void }} callbacks
 */
export function initDashboardView({ onLogout }) {
    const matkulNav = document.getElementById('matkul-nav');
    if (matkulNav) {
        matkulNav.addEventListener('click', (event) => {
            const btn = event.target.closest('button[data-matkul-id]');
            if (!btn) {
                return;
            }
            setMatkulFilterState(btn.dataset.matkulId);
            syncFilterControlsUI();
            renderTasks();
        });
    }

    const statusFilterGroup = document.getElementById('status-filter-group');
    if (statusFilterGroup) {
        statusFilterGroup.addEventListener('click', (event) => {
            const btn = event.target.closest('button[data-status]');
            if (!btn) {
                return;
            }
            setStatusFilterState(btn.dataset.status);
            syncFilterControlsUI();
            renderTasks();
        });
    }

    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (event) => {
            setSearchKeywordState(event.target.value);
            renderTasks();
        });
    }

    const addTaskBtn = document.getElementById('add-task-btn');
    if (addTaskBtn) {
        addTaskBtn.addEventListener('click', () => openTaskModal());
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            if (logoutBtn.disabled) {
                return;
            }
            logoutBtn.disabled = true;
            try {
                await onLogout();
            } finally {
                logoutBtn.disabled = false;
            }
        });
    }

    const tasksContainer = document.getElementById('tasks-container');
    if (tasksContainer) {
        tasksContainer.addEventListener('click', async (event) => {
            const actionBtn = event.target.closest('button[data-action][data-task-id]');
            if (!actionBtn) {
                return;
            }

            const { action, taskId } = actionBtn.dataset;
            if (action === 'edit') {
                openTaskModal(taskId);
                return;
            }

            const lockKey = `${action}:${taskId}`;
            if (inFlightTaskActions.has(lockKey)) {
                return;
            }

            if (action === 'toggle') {
                inFlightTaskActions.add(lockKey);
                actionBtn.disabled = true;
                try {
                    const result = await toggleTaskStatus(taskId);
                    if (!result.ok) {
                        showToast(result.error || 'Gagal mengubah status.', 'error');
                        return;
                    }
                    renderTasks();
                    const statusLabel =
                        result.task.status === 'DONE'
                            ? 'Selesai'
                            : result.task.status === 'IN_PROGRESS'
                                ? 'Sedang Dikerjakan'
                                : 'Belum Dikerjakan';
                    showToast(`Status tugas diubah menjadi ${statusLabel}`, 'info');
                } finally {
                    inFlightTaskActions.delete(lockKey);
                    actionBtn.disabled = false;
                }
                return;
            }

            if (action === 'delete') {
                const confirmed = typeof globalThis.confirm === 'function'
                    ? globalThis.confirm('Apakah Anda yakin ingin menghapus tugas ini?')
                    : true;
                if (!confirmed) {
                    return;
                }
                inFlightTaskActions.add(lockKey);
                actionBtn.disabled = true;
                try {
                    const result = await deleteTask(taskId);
                    if (!result.ok) {
                        showToast(result.error || 'Gagal menghapus tugas.', 'error');
                        return;
                    }
                    renderTasks();
                    showToast('Tugas telah dihapus.', 'info');
                } finally {
                    inFlightTaskActions.delete(lockKey);
                    actionBtn.disabled = false;
                }
            }
        });
    }
}
