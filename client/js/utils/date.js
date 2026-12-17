/**
 * Local calendar-date utilities.
 *
 * Avoids `new Date('YYYY-MM-DD')` UTC parsing pitfalls where UTC midnight
 * differs from local midnight in UTC+7 / UTC+8 / UTC+9 timezones.
 */

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Extracts calendar { year, month, day } (1-based month) in either the runtime's
 * local timezone (default) or an explicit UTC offset in minutes (used for deterministic testing).
 *
 * @param {Date} [date=new Date()]
 * @param {number} [timezoneOffsetMinutes] - Optional UTC offset in minutes (e.g. 420 for UTC+7).
 * @returns {{ year: number, month: number, day: number } | null}
 */
export function getCalendarDateParts(date = new Date(), timezoneOffsetMinutes = undefined) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
        return null;
    }

    if (typeof timezoneOffsetMinutes === 'number' && Number.isFinite(timezoneOffsetMinutes)) {
        const shifted = new Date(date.getTime() + timezoneOffsetMinutes * 60 * 1000);
        return {
            year: shifted.getUTCFullYear(),
            month: shifted.getUTCMonth() + 1,
            day: shifted.getUTCDate()
        };
    }

    return {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate()
    };
}

/**
 * Formats a Date object as a local `YYYY-MM-DD` string.
 *
 * @param {Date} [date=new Date()]
 * @param {number} [timezoneOffsetMinutes]
 * @returns {string}
 */
export function formatLocalDate(date = new Date(), timezoneOffsetMinutes = undefined) {
    const parts = getCalendarDateParts(date, timezoneOffsetMinutes);
    if (!parts) {
        return '';
    }
    const year = String(parts.year).padStart(4, '0');
    const month = String(parts.month).padStart(2, '0');
    const day = String(parts.day).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Adds calendar days to a Date safely and returns a local `YYYY-MM-DD` string.
 *
 * @param {Date} baseDate
 * @param {number} daysToAdd
 * @param {number} [timezoneOffsetMinutes]
 * @returns {string}
 */
export function addCalendarDaysFormatted(baseDate, daysToAdd, timezoneOffsetMinutes = undefined) {
    const parts = getCalendarDateParts(baseDate, timezoneOffsetMinutes);
    if (!parts) {
        return '';
    }
    const shiftedUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + daysToAdd));
    const year = String(shiftedUtc.getUTCFullYear()).padStart(4, '0');
    const month = String(shiftedUtc.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shiftedUtc.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Parses a strict `YYYY-MM-DD` string into validated calendar parts `{ year, month, day }`.
 * Returns null if the format or calendar date (e.g. 2026-02-30) is invalid.
 *
 * @param {unknown} dateStr
 * @returns {{ year: number, month: number, day: number } | null}
 */
export function parseIsoDateParts(dateStr) {
    if (typeof dateStr !== 'string') {
        return null;
    }
    const match = ISO_DATE_PATTERN.exec(dateStr.trim());
    if (!match) {
        return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() + 1 !== month ||
        probe.getUTCDate() !== day
    ) {
        return null;
    }

    return { year, month, day };
}

/**
 * Computes exact whole calendar days between the reference local date and a `YYYY-MM-DD` deadline.
 * Negative = overdue, 0 = due today, positive = days remaining.
 *
 * @param {string} deadlineStr
 * @param {Date} [referenceDate=new Date()]
 * @param {number} [timezoneOffsetMinutes]
 * @returns {number | null}
 */
export function calculateDaysUntilDeadline(
    deadlineStr,
    referenceDate = new Date(),
    timezoneOffsetMinutes = undefined
) {
    const dueParts = parseIsoDateParts(deadlineStr);
    const todayParts = getCalendarDateParts(referenceDate, timezoneOffsetMinutes);

    if (!dueParts || !todayParts) {
        return null;
    }

    const dueEpochDays = Date.UTC(dueParts.year, dueParts.month - 1, dueParts.day);
    const todayEpochDays = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);

    return Math.round((dueEpochDays - todayEpochDays) / MS_PER_DAY);
}

/**
 * Returns structured deadline indicator metadata for UI rendering.
 *
 * @param {string} deadlineStr
 * @param {string} status - 'TODO' | 'IN_PROGRESS' | 'DONE'
 * @param {Date} [referenceDate=new Date()]
 * @param {number} [timezoneOffsetMinutes]
 * @returns {{ state: 'done' | 'overdue' | 'today' | 'upcoming' | 'invalid', diffDays: number | null, label: string }}
 */
export function getDeadlineIndicator(
    deadlineStr,
    status,
    referenceDate = new Date(),
    timezoneOffsetMinutes = undefined
) {
    if (status === 'DONE') {
        return {
            state: 'done',
            diffDays: 0,
            label: 'Selesai'
        };
    }

    const diffDays = calculateDaysUntilDeadline(deadlineStr, referenceDate, timezoneOffsetMinutes);

    if (diffDays === null) {
        return {
            state: 'invalid',
            diffDays: null,
            label: 'Tanggal tidak valid'
        };
    }

    if (diffDays < 0) {
        return {
            state: 'overdue',
            diffDays,
            label: `Terlewat ${Math.abs(diffDays)} hari`
        };
    }

    if (diffDays === 0) {
        return {
            state: 'today',
            diffDays: 0,
            label: 'Hari ini!'
        };
    }

    return {
        state: 'upcoming',
        diffDays,
        label: `${diffDays} hari lagi`
    };
}
