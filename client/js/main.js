/**
 * VinTask Frontend Entry Point (v0.5.0 Full-Stack Integration).
 */

import { setUnauthorizedHandler } from './services/apiClient.js';
import { restoreSession, logout } from './services/authService.js';
import { loadCourses, loadTasks } from './services/taskService.js';
import { clearSessionDataState } from './state/store.js';
import { initAuthView, showAuthScreen, resetAuthForms } from './ui/authView.js';
import { initDashboardView, showAppScreen, renderTasks, resetDashboardUIState } from './ui/dashboardView.js';
import { initModalView } from './ui/modalView.js';
import { showToast } from './ui/toast.js';

async function loadAuthenticatedDashboard() {
    const [coursesRes, tasksRes] = await Promise.all([loadCourses(), loadTasks()]);
    if (!coursesRes.ok) {
        showToast(coursesRes.error || 'Gagal memuat daftar mata kuliah.', 'error');
    }
    if (!tasksRes.ok) {
        showToast(tasksRes.error || 'Gagal memuat daftar tugas.', 'error');
    }
    showAppScreen();
}

function handleExpiredSession() {
    clearSessionDataState();
    resetDashboardUIState();
    resetAuthForms();
    showAuthScreen();
    showToast('Sesi Anda telah berakhir. Silakan login kembali.', 'error');
}

async function bootstrap() {
    setUnauthorizedHandler(handleExpiredSession);

    initAuthView({
        onAuthenticated: async () => {
            await loadAuthenticatedDashboard();
        }
    });

    initModalView({
        onTasksChanged: () => {
            renderTasks();
        }
    });

    initDashboardView({
        onLogout: async () => {
            await logout();
            resetDashboardUIState();
            resetAuthForms();
            showAuthScreen();
            showToast('Anda telah keluar.', 'info');
        }
    });

    const sessionResult = await restoreSession();
    if (sessionResult.user) {
        await loadAuthenticatedDashboard();
    } else {
        showAuthScreen();
    }

    if (typeof globalThis !== 'undefined' && globalThis.lucide && typeof globalThis.lucide.createIcons === 'function') {
        globalThis.lucide.createIcons();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    bootstrap();
});
