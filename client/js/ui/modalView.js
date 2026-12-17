/**
 * Task Form Modal UI View.
 */

import { MATKUL_LIST } from '../config/courses.js';
import { getFilters } from '../state/store.js';
import { createTask, updateTask, getTaskById } from '../services/taskService.js';
import { showToast } from './toast.js';

function refreshIcons() {
    if (typeof globalThis !== 'undefined' && globalThis.lucide && typeof globalThis.lucide.createIcons === 'function') {
        globalThis.lucide.createIcons();
    }
}

export function populateMatkulDropdown() {
    const select = document.getElementById('task-matkul');
    if (!select) {
        return;
    }
    select.innerHTML = MATKUL_LIST
        .map((m) => `<option value="${m.id}">${m.name} (${m.code})</option>`)
        .join('');
}

export function openTaskModal(taskId = null) {
    const modal = document.getElementById('task-modal');
    const modalTitle = document.getElementById('modal-title');
    const form = document.getElementById('task-form');

    if (!modal || !modalTitle || !form) {
        return;
    }

    form.reset();

    if (taskId) {
        const task = getTaskById(taskId);
        if (!task) {
            showToast('Tugas tidak ditemukan atau Anda tidak memiliki akses.', 'error');
            return;
        }
        document.getElementById('task-id').value = task.id;
        document.getElementById('task-title').value = task.title;
        document.getElementById('task-matkul').value = task.matkulId;
        document.getElementById('task-deadline').value = task.deadline;
        document.getElementById('task-status').value = task.status;
        document.getElementById('task-desc').value = task.desc || '';
        modalTitle.innerHTML = '<i data-lucide="edit" class="w-5 h-5 text-amber-400"></i><span>Edit Tugas</span>';
    } else {
        document.getElementById('task-id').value = '';
        document.getElementById('task-status').value = 'TODO';
        const { matkulId } = getFilters();
        if (matkulId !== 'ALL') {
            document.getElementById('task-matkul').value = matkulId;
        }
        modalTitle.innerHTML = '<i data-lucide="plus-circle" class="w-5 h-5 text-indigo-400"></i><span>Tambah Tugas Baru</span>';
    }

    modal.classList.remove('hidden');
    refreshIcons();
}

export function closeTaskModal() {
    const modal = document.getElementById('task-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

/**
 * Binds event listeners for the task modal.
 * @param {{ onTasksChanged: () => void }} callbacks
 */
export function initModalView({ onTasksChanged }) {
    populateMatkulDropdown();

    const closeBtn = document.getElementById('close-modal-btn');
    const cancelBtn = document.getElementById('cancel-modal-btn');
    const form = document.getElementById('task-form');
    const modal = document.getElementById('task-modal');

    if (closeBtn) {
        closeBtn.addEventListener('click', closeTaskModal);
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', closeTaskModal);
    }

    if (modal) {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                closeTaskModal();
            }
        });
    }

    if (form) {
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const id = document.getElementById('task-id')?.value || '';
            const payload = {
                title: document.getElementById('task-title')?.value || '',
                matkulId: document.getElementById('task-matkul')?.value || '',
                deadline: document.getElementById('task-deadline')?.value || '',
                status: document.getElementById('task-status')?.value || 'TODO',
                desc: document.getElementById('task-desc')?.value || ''
            };

            const result = id ? updateTask(id, payload) : createTask(payload);
            if (!result.ok) {
                showToast(result.error || 'Gagal menyimpan tugas.', 'error');
                return;
            }

            showToast(id ? 'Tugas berhasil diperbarui!' : 'Tugas baru berhasil ditambahkan!', 'success');
            closeTaskModal();
            onTasksChanged();
        });
    }
}
