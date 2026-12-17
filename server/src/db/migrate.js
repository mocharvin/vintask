import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

export async function listMigrationFiles(dir = MIGRATIONS_DIR) {
    const entries = await fs.readdir(dir);
    return entries.filter((name) => name.endsWith('.sql')).sort();
}

export async function runMigrations(pool = getPool(), dir = MIGRATIONS_DIR) {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(100) PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    const appliedRes = await pool.query('SELECT version FROM schema_migrations');
    const appliedVersions = new Set(appliedRes.rows.map((row) => row.version));
    const files = await listMigrationFiles(dir);
    const newlyApplied = [];

    for (const file of files) {
        if (appliedVersions.has(file)) {
            continue;
        }
        const sql = await fs.readFile(path.join(dir, file), 'utf8');
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(sql);
            await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
            await client.query('COMMIT');
            newlyApplied.push(file);
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }
    }
    return newlyApplied;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
    runMigrations()
        .then((applied) => console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'No pending migrations.'))
        .catch((err) => {
            console.error('Migration failed:', err.message);
            process.exitCode = 1;
        })
        .finally(() => closePool());
}
