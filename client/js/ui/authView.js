/**
 * Authentication UI View (Login & Registration tabs/forms with loading & duplicate-submit guard).
 */

import { login, register } from '../services/authService.js';
import { showToast } from './toast.js';

const ACTIVE_TAB_CLASS = 'flex-1 py-2 text-sm font-medium rounded-lg transition-all text-white bg-indigo-600 shadow-sm';
const INACTIVE_TAB_CLASS = 'flex-1 py-2 text-sm font-medium rounded-lg transition-all text-slate-400 hover:text-white';

let authSubmitting = false;

function setButtonLoading(form, isLoading, loadingText, defaultText) {
    const btn = form?.querySelector('button[type="submit"]');
    if (!btn) {
        return;
    }
    btn.disabled = isLoading;
    btn.classList.toggle('opacity-60', isLoading);
    btn.classList.toggle('cursor-not-allowed', isLoading);
    const label = btn.querySelector('span');
    if (label) {
        label.textContent = isLoading ? loadingText : defaultText;
    }
}

export function switchAuthTab(tab) {
    const loginForm = document.getElementById('login-form');
    const regForm = document.getElementById('register-form');
    const loginBtn = document.getElementById('tab-login-btn');
    const regBtn = document.getElementById('tab-register-btn');

    if (!loginForm || !regForm || !loginBtn || !regBtn) {
        return;
    }

    if (tab === 'login') {
        loginForm.classList.remove('hidden');
        regForm.classList.add('hidden');
        loginBtn.className = ACTIVE_TAB_CLASS;
        regBtn.className = INACTIVE_TAB_CLASS;
    } else {
        loginForm.classList.add('hidden');
        regForm.classList.remove('hidden');
        regBtn.className = ACTIVE_TAB_CLASS;
        loginBtn.className = INACTIVE_TAB_CLASS;
    }
}

export function resetAuthForms() {
    const loginForm = document.getElementById('login-form');
    const regForm = document.getElementById('register-form');
    if (loginForm) {
        loginForm.reset();
    }
    if (regForm) {
        regForm.reset();
    }
    switchAuthTab('login');
}

export function showAuthScreen() {
    const authScreen = document.getElementById('auth-screen');
    const appScreen = document.getElementById('app-screen');
    if (authScreen) {
        authScreen.classList.remove('hidden');
    }
    if (appScreen) {
        appScreen.classList.add('hidden');
    }
}

/**
 * Binds event listeners for the authentication screen.
 * @param {{ onAuthenticated: () => Promise<void> | void }} callbacks
 */
export function initAuthView({ onAuthenticated }) {
    const loginTabBtn = document.getElementById('tab-login-btn');
    const registerTabBtn = document.getElementById('tab-register-btn');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    if (loginTabBtn) {
        loginTabBtn.addEventListener('click', () => switchAuthTab('login'));
    }

    if (registerTabBtn) {
        registerTabBtn.addEventListener('click', () => switchAuthTab('register'));
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (authSubmitting) {
                return;
            }
            authSubmitting = true;
            setButtonLoading(loginForm, true, 'Memproses...', 'Masuk Aplikasi');

            try {
                const username = document.getElementById('login-username')?.value || '';
                const password = document.getElementById('login-password')?.value || '';

                const result = await login(username, password);
                if (result.ok && result.user) {
                    showToast(`Selamat datang kembali, ${result.user.name}!`, 'success');
                    resetAuthForms();
                    await onAuthenticated();
                } else {
                    showToast(result.error || 'Login gagal.', 'error');
                }
            } finally {
                authSubmitting = false;
                setButtonLoading(loginForm, false, 'Memproses...', 'Masuk Aplikasi');
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (authSubmitting) {
                return;
            }
            authSubmitting = true;
            setButtonLoading(registerForm, true, 'Mendaftarkan...', 'Buat Akun Sekarang');

            try {
                const fullName = document.getElementById('reg-fullname')?.value || '';
                const username = document.getElementById('reg-username')?.value || '';
                const password = document.getElementById('reg-password')?.value || '';

                const result = await register(fullName, username, password);
                if (result.ok) {
                    showToast('Akun berhasil dibuat!', 'success');
                    resetAuthForms();
                    await onAuthenticated();
                } else {
                    showToast(result.error || 'Pendaftaran gagal.', 'error');
                }
            } finally {
                authSubmitting = false;
                setButtonLoading(registerForm, false, 'Mendaftarkan...', 'Buat Akun Sekarang');
            }
        });
    }
}
