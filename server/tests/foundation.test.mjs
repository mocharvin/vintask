import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import { loadEnv } from '../src/config/env.js';
import { buildPoolConfig, checkDatabaseHealth, closePool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { listMigrationFiles, MIGRATIONS_DIR } from '../src/db/migrate.js';
import { PRESET_COURSES } from '../src/db/seed.js';

async function withServer(app, fn) {
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    try {
        await fn(`http://127.0.0.1:${port}`);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

test('1. [Mocked] Env config and PostgreSQL pool builder normalize defaults and DATABASE_URL', () => {
    const defaultEnv = loadEnv({});
    assert.equal(defaultEnv.port, 3000);
    assert.equal(defaultEnv.pg.database, 'vintask');
    assert.equal(defaultEnv.pg.max, 10);

    const urlEnv = loadEnv({ DATABASE_URL: 'postgresql://u:p@localhost:5432/vintask_test', PGPOOL_MAX: '20' });
    const poolCfg = buildPoolConfig(urlEnv);
    assert.equal(poolCfg.connectionString, 'postgresql://u:p@localhost:5432/vintask_test');
    assert.equal(poolCfg.max, 20);
});

test('2. [Mocked] GET /api/health returns 200 when database is connected', async () => {
    const app = createApp({
        checkDb: async () => ({ connected: true, latencyMs: 3 })
    });

    await withServer(app, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/health`);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.status, 'ok');
        assert.equal(body.service, 'vintask-api');
        assert.equal(body.database.status, 'connected');
        assert.equal(body.database.latencyMs, 3);
    });
});

test('3. [Mocked] GET /api/health returns 503 when database is disconnected', async () => {
    const app = createApp({
        checkDb: async () => ({ connected: false, error: 'ECONNREFUSED' })
    });

    await withServer(app, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/health`);
        assert.equal(res.status, 503);
        const body = await res.json();
        assert.equal(body.status, 'degraded');
        assert.equal(body.database.status, 'disconnected');
    });
});

test('4. [Mocked] Unknown API routes return JSON 404', async () => {
    const app = createApp({
        checkDb: async () => ({ connected: true, latencyMs: 1 })
    });

    await withServer(app, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/non-existent`);
        assert.equal(res.status, 404);
        const body = await res.json();
        assert.equal(body.error, 'Not Found');
    });
});

test('5. [Static] Versioned SQL migrations enforce UUID PKs, case-insensitive username, DATE, TIMESTAMPTZ, FKs, and indexes', async () => {
    const files = await listMigrationFiles(MIGRATIONS_DIR);
    assert.deepEqual(files, [
        '001_create_users.sql',
        '002_create_courses.sql',
        '003_create_tasks.sql',
        '004_create_sessions.sql'
    ]);

    const usersSql = await fs.readFile(path.join(MIGRATIONS_DIR, '001_create_users.sql'), 'utf8');
    assert.match(usersSql, /id UUID PRIMARY KEY DEFAULT gen_random_uuid\(\)/i);
    assert.match(usersSql, /CREATE UNIQUE INDEX[\s\S]*ON users \(LOWER\(username\)\)/i);
    assert.match(usersSql, /TIMESTAMPTZ/i);
    assert.doesNotMatch(usersSql, /INSERT INTO users/i);

    const coursesSql = await fs.readFile(path.join(MIGRATIONS_DIR, '002_create_courses.sql'), 'utf8');
    assert.match(coursesSql, /id UUID PRIMARY KEY DEFAULT gen_random_uuid\(\)/i);
    assert.match(coursesSql, /TIMESTAMPTZ/i);

    const tasksSql = await fs.readFile(path.join(MIGRATIONS_DIR, '003_create_tasks.sql'), 'utf8');
    assert.match(tasksSql, /id UUID PRIMARY KEY DEFAULT gen_random_uuid\(\)/i);
    assert.match(tasksSql, /REFERENCES users\(id\)/i);
    assert.match(tasksSql, /REFERENCES courses\(id\)/i);
    assert.match(tasksSql, /deadline DATE NOT NULL/i);
    assert.match(tasksSql, /TIMESTAMPTZ/i);
    assert.match(tasksSql, /CREATE INDEX/i);
});

test('6. [Static] Course seeder contains exactly 9 preset courses and no hardcoded admin credentials', async () => {
    assert.equal(PRESET_COURSES.length, 9);
    const slugs = PRESET_COURSES.map((c) => c.slug);
    assert.deepEqual(slugs, ['algodat', 'pbo', 'imk', 'etprof', 'sbd', 'metnum', 'jarkom', 'so', 'ai']);

    const seedSource = await fs.readFile(new URL('../src/db/seed.js', import.meta.url), 'utf8');
    assert.doesNotMatch(seedSource, /INSERT INTO users/i);
    assert.doesNotMatch(seedSource, /password/i);
});

test('7. [Real DB] PostgreSQL live connectivity check (skips if no live DB configured)', async (t) => {
    if (!process.env.DATABASE_URL && !process.env.PGPASSWORD) {
        t.skip('No live PostgreSQL credentials configured in environment.');
        return;
    }
    const health = await checkDatabaseHealth();
    await closePool();
    assert.equal(health.connected, true);
});
