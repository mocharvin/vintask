/**
 * Safe text sanitization and normalization utilities.
 */

const HTML_ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
};

/**
 * Escapes HTML special characters safely.
 * Returns an empty string for null or undefined inputs instead of throwing.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
    if (value === null || value === undefined) {
        return '';
    }
    return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

/**
 * Converts a value to a trimmed string safely.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeTrimmedText(value) {
    if (value === null || value === undefined) {
        return '';
    }
    return String(value).trim();
}
