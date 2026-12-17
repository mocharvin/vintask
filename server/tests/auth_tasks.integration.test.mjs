import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedCourses } from '../src/db/seed.js';
import { hashPassword, verifyPassword } from '../src/utils/security.js';

const { Pool } = pg;

function extractCookies(setCookieHeaders) {
    const jar = {};
    for (const raw of setCookieHeaders || []) {
        const [pair] = raw.split(';');
        const idx = pair.indexOf('=');
        if (idx > 0) {
            jar[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
        }
    }
    return jar;
}

function cookieHeader(jar) {
    return Object.entries(jar)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
}

async function resolveTestPool() {
    const testDbUrl = process.env.TEST_DATABASE_URL || '';
    if (testDbUrl) {
        const pool = new Pool({ connectionString: testDbUrl });
        await pool.query('SELECT 1');
        return { pool, cleanup: async () => pool.end() };
    }

    // Build an isolated test database `vintask_test` alongside configured PG credentials
    const baseCfg = env.databaseUrl
        ? { connectionString: env.databaseUrl }
        : {
              host: env.pg.host,
              port: env.pg.port,
              database: env.pg.database,
              user: env.pg.user,
              password: env.pg.password
          };

    const adminPool = new Pool(baseCfg);
    try {
        await adminPool.query('SELECT 1');
    } catch {
        await adminPool.end();
        return null;
    }

    const testDbName = 'vintask_test';
    try {
        const exists = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [testDbName]);
        if (exists.rows.length === 0) {
            await adminPool.query(`CREATE DATABASE ${testDbName}`);
        }
        await adminPool.end();

        const testCfg = env.databaseUrl
            ? { connectionString: env.databaseUrl.replace(/\/[^/?]+(\?|$)/, `/${testDbName}$1`) }
            : {
                  host: env.pg.host,
                  port: env.pg.port,
                  database: testDbName,
                  user: env.pg.user,
                  password: env.pg.password
              };

        const pool = new Pool(testCfg);
        await pool.query('SELECT 1');
        return { pool, cleanup: async () => pool.end() };
    } catch {
        // Fallback when DB role lacks CREATEDB: isolate inside an ephemeral schema
        const schemaName = `vintask_test_${Date.now()}`;
        await adminPool.query(`CREATE SCHEMA ${schemaName}`);
        await adminPool.end();

        const schemaPool = new Pool({
            ...baseCfg,
            options: `-c search_path=${schemaName},public`
        });
        await schemaPool.query('SELECT 1');
        return {
            pool: schemaPool,
            cleanup: async () => {
                await schemaPool.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
                await schemaPool.end();
            }
        };
    }
}

test('Unit: Argon2id hashes and verifies passwords correctly', async () => {
    const hash = await hashPassword('StrongPass123!');
    assert.match(hash, /^\$argon2id\$/);
    assert.equal(await verifyPassword(hash, 'StrongPass123!'), true);
    assert.equal(await verifyPassword(hash, 'WrongPass'), false);
});

test('Integration [Real PostgreSQL]: Auth, sessions, CSRF, rate limit, courses, and task CRUD', async (t) => {
    const setup = await resolveTestPool();
    if (!setup) {
        t.skip('PostgreSQL is not reachable for real database integration tests.');
        return;
    }

    const { pool, cleanup } = setup;
    let server;

    try {
        await runMigrations(pool);
        await pool.query('TRUNCATE TABLE sessions, tasks, users RESTART IDENTITY CASCADE');
        await seedCourses(pool);

        const app = createApp({
            pool,
            checkDb: async () => ({ connected: true, latencyMs: 1 }),
            loginRateLimitOptions: { windowMs: 60_000, maxAttempts: 4 }
        });

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const baseUrl = `http://127.0.0.1:${server.address().port}`;

        // 1. Register user A (attempting role: 'admin' must be ignored -> 'user')
        const regRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: 'Alice_01',
                name: 'Alice Student',
                password: 'Password123!',
                role: 'admin'
            })
        });
        assert.equal(regRes.status, 201);
        const regBody = await regRes.json();
        assert.equal(regBody.user.role, 'user');
        assert.equal('password_hash' in regBody.user, false);
        const aliceCookies = extractCookies(regRes.headers.getSetCookie());
        assert.ok(aliceCookies.vintask_session);
        assert.ok(aliceCookies.vintask_csrf);

        // 2. Duplicate case-insensitive username -> 409
        const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: 'alice_01',
                name: 'Duplicate',
                password: 'Password123!'
            })
        });
        assert.equal(dupRes.status, 409);

        // 3. GET /api/auth/me works with session cookie
        const meRes = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: cookieHeader(aliceCookies) }
        });
        assert.equal(meRes.status, 200);
        const meBody = await meRes.json();
        assert.equal(meBody.user.username, 'Alice_01');
        assert.equal('password_hash' in meBody.user, false);

        // 4. Login rotates session token (old token becomes invalid)
        const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieHeader(aliceCookies)
            },
            body: JSON.stringify({ username: 'alice_01', password: 'Password123!' })
        });
        assert.equal(loginRes.status, 200);
        const rotatedCookies = extractCookies(loginRes.headers.getSetCookie());
        assert.notEqual(rotatedCookies.vintask_session, aliceCookies.vintask_session);

        const oldSessionCheck = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: cookieHeader(aliceCookies) }
        });
        assert.equal(oldSessionCheck.status, 401);

        // 5. Protected GET /api/courses returns 9 courses
        const coursesRes = await fetch(`${baseUrl}/api/courses`, {
            headers: { Cookie: cookieHeader(rotatedCookies) }
        });
        assert.equal(coursesRes.status, 200);
        const { courses } = await coursesRes.json();
        assert.equal(courses.length, 9);
        const courseId = courses[0].id;

        // 6. CSRF protection blocks POST /api/tasks without X-CSRF-Token
        const csrfFail = await fetch(`${baseUrl}/api/tasks`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieHeader(rotatedCookies)
            },
            body: JSON.stringify({
                title: 'No CSRF Task',
                courseId,
                deadline: '2026-12-25',
                status: 'TODO'
            })
        });
        assert.equal(csrfFail.status, 403);

        // 7. Create, list, update, patch status, and ownership check
        const createRes = await fetch(`${baseUrl}/api/tasks`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieHeader(rotatedCookies),
                'X-CSRF-Token': rotatedCookies.vintask_csrf
            },
            body: JSON.stringify({
                title: 'Implementasi Graph',
                courseId,
                deadline: '2026-12-25',
                status: 'TODO',
                description: 'BFS dan DFS'
            })
        });
        assert.equal(createRes.status, 201);
        const { task } = await createRes.json();
        assert.equal(task.deadline, '2026-12-25');

        // Register user B -> cannot modify/delete Alice's task (403) and sees 0 tasks
        const regB = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'bob_02', name: 'Bob', password: 'Password123!' })
        });
        const bobCookies = extractCookies(regB.headers.getSetCookie());

        const bobList = await fetch(`${baseUrl}/api/tasks`, {
            headers: { Cookie: cookieHeader(bobCookies) }
        });
        assert.equal((await bobList.json()).tasks.length, 0);

        const bobDelete = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
            method: 'DELETE',
            headers: {
                Cookie: cookieHeader(bobCookies),
                'X-CSRF-Token': bobCookies.vintask_csrf
            }
        });
        assert.equal(bobDelete.status, 403);

        // Alice updates & patches status & deletes own task
        const patchRes = await fetch(`${baseUrl}/api/tasks/${task.id}/status`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieHeader(rotatedCookies),
                'X-CSRF-Token': rotatedCookies.vintask_csrf
            },
            body: JSON.stringify({ status: 'DONE' })
        });
        assert.equal(patchRes.status, 200);
        assert.equal((await patchRes.json()).task.status, 'DONE');

        const delRes = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
            method: 'DELETE',
            headers: {
                Cookie: cookieHeader(rotatedCookies),
                'X-CSRF-Token': rotatedCookies.vintask_csrf
            }
        });
        assert.equal(delRes.status, 200);

        // 8. Logout invalidates session
        const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
            method: 'POST',
            headers: {
                Cookie: cookieHeader(rotatedCookies),
                'X-CSRF-Token': rotatedCookies.vintask_csrf
            }
        });
        assert.equal(logoutRes.status, 200);

        const afterLogout = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: cookieHeader(rotatedCookies) }
        });
        assert.equal(afterLogout.status, 401);

        // 9. Login rate limiting triggers 429 after maxAttempts
        for (let i = 0; i < 4; i++) {
            await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: 'ratelimit_user', password: 'wrongpassword' })
            });
        }
        const limitedRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'ratelimit_user', password: 'wrongpassword' })
        });
        assert.equal(limitedRes.status, 429);
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await cleanup();
    }
});
