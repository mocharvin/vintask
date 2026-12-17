import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);

/**
 * Preset nine courses matching VinTask frontend configuration.
 * Note: No admin or user credentials are seeded here.
 */
export const PRESET_COURSES = Object.freeze([
    {
        slug: 'algodat',
        name: 'Algoritma dan Struktur Data',
        code: 'Algodat',
        color: 'from-blue-500 to-indigo-600',
        badge: 'bg-blue-500/10 text-blue-400 border-blue-500/30'
    },
    {
        slug: 'pbo',
        name: 'Pemrograman Berorientasi Objek',
        code: 'PBO',
        color: 'from-purple-500 to-pink-600',
        badge: 'bg-purple-500/10 text-purple-400 border-purple-500/30'
    },
    {
        slug: 'imk',
        name: 'Interaksi Manusia dan Komputer',
        code: 'IMK',
        color: 'from-pink-500 to-rose-600',
        badge: 'bg-pink-500/10 text-pink-400 border-pink-500/30'
    },
    {
        slug: 'etprof',
        name: 'Etika Profesi IT',
        code: 'Etprof',
        color: 'from-amber-500 to-orange-600',
        badge: 'bg-amber-500/10 text-amber-400 border-amber-500/30'
    },
    {
        slug: 'sbd',
        name: 'Sistem Basis Data',
        code: 'SBD',
        color: 'from-emerald-500 to-teal-600',
        badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
    },
    {
        slug: 'metnum',
        name: 'Metode Numerik',
        code: 'Metnum',
        color: 'from-cyan-500 to-blue-600',
        badge: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
    },
    {
        slug: 'jarkom',
        name: 'Jaringan Komputer',
        code: 'Jarkom',
        color: 'from-indigo-500 to-purple-600',
        badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
    },
    {
        slug: 'so',
        name: 'Sistem Operasi',
        code: 'SO',
        color: 'from-red-500 to-pink-600',
        badge: 'bg-red-500/10 text-red-400 border-red-500/30'
    },
    {
        slug: 'ai',
        name: 'Kecerdasan Buatan',
        code: 'AI',
        color: 'from-violet-500 to-fuchsia-600',
        badge: 'bg-violet-500/10 text-violet-400 border-violet-500/30'
    }
]);

/**
 * Idempotently seeds the nine preset courses into PostgreSQL.
 * @param {import('pg').Pool} [pool=getPool()]
 */
export async function seedCourses(pool = getPool()) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        for (const course of PRESET_COURSES) {
            await client.query(
                `
                INSERT INTO courses (slug, name, code, color, badge)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (slug) DO UPDATE
                SET name = EXCLUDED.name,
                    code = EXCLUDED.code,
                    color = EXCLUDED.color,
                    badge = EXCLUDED.badge,
                    updated_at = NOW();
                `,
                [course.slug, course.name, course.code, course.color, course.badge]
            );
        }
        await client.query('COMMIT');
        return PRESET_COURSES.length;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
    seedCourses()
        .then((count) => {
            console.log(`Seeded ${count} preset courses.`);
        })
        .catch((err) => {
            console.error('Seeding failed:', err.message);
            process.exitCode = 1;
        })
        .finally(() => closePool());
}
