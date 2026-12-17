/**
 * Safe Toast Notification UI component.
 * Uses `textContent` instead of `innerHTML` to prevent XSS from user-provided strings.
 */

const TOAST_STYLES = {
    success: 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200',
    error: 'bg-red-950/90 border-red-500/50 text-red-200',
    info: 'bg-indigo-950/90 border-indigo-500/50 text-indigo-200',
    default: 'bg-slate-800 border-slate-700 text-white'
};

/**
 * Displays a temporary toast notification.
 * @param {string} message
 * @param {'info' | 'success' | 'error'} [type='info']
 */
export function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) {
        return;
    }

    const toast = document.createElement('div');
    const bgClass = TOAST_STYLES[type] || TOAST_STYLES.default;

    toast.className = `pointer-events-auto px-4 py-3 rounded-xl border ${bgClass} shadow-xl text-xs font-medium flex items-center gap-2 transition-all duration-300 transform translate-y-2 opacity-0`;

    const textSpan = document.createElement('span');
    textSpan.textContent = message === null || message === undefined ? '' : String(message);
    toast.appendChild(textSpan);

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
    }, 10);

    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
