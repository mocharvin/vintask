/**
 * Preset academic courses configuration for VinTask.
 */
export const MATKUL_LIST = Object.freeze([
    {
        id: 'algodat',
        name: 'Algoritma dan Struktur Data',
        code: 'Algodat',
        color: 'from-blue-500 to-indigo-600',
        badge: 'bg-blue-500/10 text-blue-400 border-blue-500/30'
    },
    {
        id: 'pbo',
        name: 'Pemrograman Berorientasi Objek',
        code: 'PBO',
        color: 'from-purple-500 to-pink-600',
        badge: 'bg-purple-500/10 text-purple-400 border-purple-500/30'
    },
    {
        id: 'imk',
        name: 'Interaksi Manusia dan Komputer',
        code: 'IMK',
        color: 'from-pink-500 to-rose-600',
        badge: 'bg-pink-500/10 text-pink-400 border-pink-500/30'
    },
    {
        id: 'etprof',
        name: 'Etika Profesi IT',
        code: 'Etprof',
        color: 'from-amber-500 to-orange-600',
        badge: 'bg-amber-500/10 text-amber-400 border-amber-500/30'
    },
    {
        id: 'sbd',
        name: 'Sistem Basis Data',
        code: 'SBD',
        color: 'from-emerald-500 to-teal-600',
        badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
    },
    {
        id: 'metnum',
        name: 'Metode Numerik',
        code: 'Metnum',
        color: 'from-cyan-500 to-blue-600',
        badge: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
    },
    {
        id: 'jarkom',
        name: 'Jaringan Komputer',
        code: 'Jarkom',
        color: 'from-indigo-500 to-purple-600',
        badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
    },
    {
        id: 'so',
        name: 'Sistem Operasi',
        code: 'SO',
        color: 'from-red-500 to-pink-600',
        badge: 'bg-red-500/10 text-red-400 border-red-500/30'
    },
    {
        id: 'ai',
        name: 'Kecerdasan Buatan',
        code: 'AI',
        color: 'from-violet-500 to-fuchsia-600',
        badge: 'bg-violet-500/10 text-violet-400 border-violet-500/30'
    }
]);

export const FALLBACK_COURSE = Object.freeze({
    id: 'umum',
    name: 'Mata Kuliah Umum',
    code: 'Umum',
    color: 'from-slate-500 to-slate-600',
    badge: 'bg-slate-700 text-slate-300 border-slate-600'
});

/**
 * Finds a course definition by its ID, returning FALLBACK_COURSE if not found.
 * @param {string} courseId
 */
export function getCourseById(courseId) {
    return MATKUL_LIST.find((course) => course.id === courseId) || FALLBACK_COURSE;
}
