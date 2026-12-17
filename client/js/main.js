/**
 * VinTask Frontend Entry Point.
 */

import { initUsers, restoreSession, logout } from './services/authService.js';
import { initTasks } from './services/taskService.js';
import { initAuthView, showAuthScreen, resetAuthForms } from './ui/authView.js';
import { initDashboardView, showAppScreen, renderTasks, resetDashboardUIState } from './ui/dashboardView.js';
import { initModalView } from './ui/modalView.js';
import { showToast } from './ui/toast.js';

function bootstrap() {
    const usersInit = initUsers();
    const tasksInit = initTasks();

    initAuthView({
        onAuthenticated: () => {
            showAppScreen();
        }
    });

    initModalView({
        onTasksChanged: () => {
            renderTasks();
        }
    });

    initDashboardView({
        onLogout: () => {
            logout();
            resetDashboardUIState();
            resetAuthForms();
            showAuthScreen();
            showToast('Anda telah keluar.', 'info');
        }
    });

    const sessionResult = restoreSession();
    if (sessionResult.user) {
        showAppScreen();
    } else {
        showAuthScreen();
        if (sessionResult.corrupted) {
            showToast('Sesi sebelumnya rusak dan telah direset. Silakan login kembali.', 'error');
        }
    }

    if (usersInit.recoveryWarning) {
        showToast(usersInit.recoveryWarning, 'error');
    }
    if (tasksInit.recoveryWarning) {
        showToast(tasksInit.recoveryWarning, 'error');
    }

    if (typeof globalThis !== 'undefined' && globalThis.lucide && typeof globalThis.lucide.createIcons === 'function') {
        globalThis.lucide.createIcons();
    }
}

document.addEventListener('DOMContentLoaded', bootstrap);
