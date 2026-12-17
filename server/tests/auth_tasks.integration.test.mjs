import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

import { createApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedCourses } from '../src/db/seed.js';
import { hashPassword, verifyPassword } from '../src/utils/security.js';
import { createLoginRateLimiter } from '../src/middlewares/rateLimit.js';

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

/**
 * Enforces an explicit, dedicated TEST_DATABASE_URL with a database-name safety guard.
 * Never falls back to development DATABASE_URL / PGDATABASE.
 */
export function validateTestDatabaseUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') {
        return null;
    }
    const parsed = new URL(rawUrl);
    const dbName = parsed.pathname.replace(/^\//, '').trim();
    if (!dbName || !/(^|[_-])test$/i.test(dbName) || dbName.toLowerCase() === 'vintask') {
        throw new Error(
            `Refusing to run destructive integration tests against non-test database "${dbName}". Database name must end with "_test" or "-test".`
        );
    }
    return rawUrl;
}

async function withServer(app, fn) {
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
        await fn(`http://127.0.0.1:${server.address().port}`);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

test('1. [Unit] Argon2id hashes and verifies passwords correctly', async () => {
    const hash = await hashPassword('StrongPass123!');
    assert.match(hash, /^\$argon2id\$/);
    assert.equal(await verifyPassword(hash, 'StrongPass123!'), true);
    assert.equal(await verifyPassword(hash, 'WrongPass'), false);
});

test('2. [Unit] Test database safety guard rejects non-test database names', () => {
    assert.equal(validateTestDatabaseUrl(''), null);
    assert.throws(() => validateTestDatabaseUrl('postgresql://u:p@localhost:5432/vintask'), /Refusing/);
    assert.throws(() => validateTestDatabaseUrl('postgresql://u:p@localhost:5432/postgres'), /Refusing/);
    assert.equal(
        validateTestDatabaseUrl('postgresql://u:p@localhost:5432/vintask_test'),
        'postgresql://u:p@localhost:5432/vintask_test'
    );
});

test('3. [Unit] Cross-origin requests are rejected on login, register, and tasks (403)', async () => {
    const mockPool = { query: async () => ({ rows: [] }) };
    const app = createApp({
        pool: mockPool,
        checkDb: async () => ({ connected: true, latencyMs: 1 })
    });

    await withServer(app, async (baseUrl) => {
        for (const route of ['/api/auth/login', '/api/auth/register', '/api/tasks']) {
            const res = await fetch(`${baseUrl}${route}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Origin: 'https://evil.example'
                },
                body: JSON.stringify({})
            });
            assert.equal(res.status, 403, `Expected 403 for cross-origin POST ${route}`);
        }
    });
});

test('4. [Unit] Invalid inputs on register and login return 400', async () => {
    const mockPool = { query: async () => ({ rows: [] }) };
    const app = createApp({
        pool: mockPool,
        checkDb: async () => ({ connected: true, latencyMs: 1 })
    });

    await withServer(app, async (baseUrl) => {
        const badUser = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'a', name: 'A', password: 'Password123!' })
        });
        assert.equal(badUser.status, 400);

        const shortPass = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'valid_user', name: 'Valid', password: '123' })
        });
        assert.equal(shortPass.status, 400);

        const emptyLogin = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: '', password: '' })
        });
        assert.equal(emptyLogin.status, 400);
    });
});

test('5. [Unit] Rate limiter enforces per-IP limit and bounds tracked key memory', () => {
    const limiter = createLoginRateLimiter({
        windowMs: 60_000,
        maxAttempts: 5,
        maxIpAttempts: 3,
        maxTrackedKeys: 2
    });

    const invoke = (ip, username) => {
        let status = 200;
        let nextCalled = false;
        const req = { ip, body: { username } };
        const res = {
            setHeader: () => {},
            status: (code) => {
                status = code;
                return { json: () => {} };
            }
        };
        limiter(req, res, () => {
            nextCalled = true;
        });
        return { status, nextCalled };
    };

    // Per-IP limit (3) triggers across different usernames from same IP
    assert.equal(invoke('10.0.0.1', 'u1').nextCalled, true);
    assert.equal(invoke('10.0.0.1', 'u2').nextCalled, true);
    assert.equal(invoke('10.0.0.1', 'u3').nextCalled, true);
    assert.equal(invoke('10.0.0.1', 'u4').status, 429);

    // Memory bound caps tracked IP keys at maxTrackedKeys (2)
    invoke('10.0.0.2', 'a');
    invoke('10.0.0.3', 'b');
    const sizes = limiter._getTrackedSizes();
    assert.ok(sizes.ipKeys <= 2);
    assert.ok(sizes.accountKeys <= 2);
});

test('6. [Real DB] Full integration: auth, session expiration/rotation, admin authz, task PUT/CRUD, invalid inputs', async (t) => {
    const testDbUrl = validateTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    if (!testDbUrl) {
        t.skip('TEST_DATABASE_URL is not set; skipping destructive PostgreSQL integration tests.');
        return;
    }

    const pool = new Pool({ connectionString: testDbUrl });
    try {
        // Verify actual connected database name and dedicated non-superuser test role before destructive SQL
        const identity = await pool.query('SELECT current_database() AS db, current_user AS usr');
        const connectedDb = identity.rows[0]?.db || '';
        const connectedUser = identity.rows[0]?.usr || '';
        if (!/(^|[_-])test$/i.test(connectedDb) || connectedDb.toLowerCase() === 'vintask') {
            throw new Error(`Unsafe connected database "${connectedDb}". Aborting destructive tests.`);
        }
        if (connectedUser.toLowerCase() === 'postgres' || !/test/i.test(connectedUser)) {
            throw new Error(`Refusing destructive tests under non-test role "${connectedUser}".`);
        }

        await runMigrations(pool);
        await pool.query('TRUNCATE TABLE sessions, tasks, users RESTART IDENTITY CASCADE');
        await seedCourses(pool);

        const app = createApp({
            pool,
            checkDb: async () => ({ connected: true, latencyMs: 1 }),
            loginRateLimitOptions: { windowMs: 60_000, maxAttempts: 5, maxIpAttempts: 20 }
        });

        await withServer(app, async (baseUrl) => {
            // 1. Register Alice (privilege escalation blocked)
            const regA = await fetch(`${baseUrl}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: 'Alice_01',
                    name: 'Alice',
                    password: 'Password123!',
                    role: 'admin'
                })
            });
            assert.equal(regA.status, 201);
            const aliceUser = (await regA.json()).user;
            assert.equal(aliceUser.role, 'user');
            const initialAliceCookies = extractCookies(regA.headers.getSetCookie());

            // 2. Duplicate case-insensitive username -> 409
            const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: 'alice_01',
                    name: 'Duplicate Alice',
                    password: 'Password123!'
                })
            });
            assert.equal(dupRes.status, 409);

            // 3. Session rotation on login invalidates old session token
            const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieHeader(initialAliceCookies)
                },
                body: JSON.stringify({ username: 'alice_01', password: 'Password123!' })
            });
            assert.equal(loginRes.status, 200);
            const aliceCookies = extractCookies(loginRes.headers.getSetCookie());
            assert.notEqual(aliceCookies.vintask_session, initialAliceCookies.vintask_session);

            const oldSessionMe = await fetch(`${baseUrl}/api/auth/me`, {
                headers: { Cookie: cookieHeader(initialAliceCookies) }
            });
            assert.equal(oldSessionMe.status, 401);

            // 4. Fetch courses
            const coursesRes = await fetch(`${baseUrl}/api/courses`, {
                headers: { Cookie: cookieHeader(aliceCookies) }
            });
            const { courses } = await coursesRes.json();
            assert.equal(courses.length, 9);
            const courseId = courses[0].id;

            // 5. Missing CSRF token -> 403
            const missingCsrf = await fetch(`${baseUrl}/api/tasks`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieHeader(aliceCookies)
                },
                body: JSON.stringify({ title: 'No CSRF', courseId, deadline: '2026-12-25', status: 'TODO' })
            });
            assert.equal(missingCsrf.status, 403);

            // 6. Invalid task inputs -> 400
            const badTask = await fetch(`${baseUrl}/api/tasks`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieHeader(aliceCookies),
                    'X-CSRF-Token': aliceCookies.vintask_csrf
                },
                body: JSON.stringify({ title: 'Bad Date', courseId, deadline: '2026-02-30', status: 'TODO' })
            });
            assert.equal(badTask.status, 400);

            // 7. Create & PUT update task
            const createRes = await fetch(`${baseUrl}/api/tasks`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieHeader(aliceCookies),
                    'X-CSRF-Token': aliceCookies.vintask_csrf
                },
                body: JSON.stringify({
                    title: 'Task Awal',
                    courseId,
                    deadline: '2026-12-25',
                    status: 'TODO',
                    description: 'Deskripsi awal'
                })
            });
            assert.equal(createRes.status, 201);
            const { task } = await createRes.json();

            const putRes = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieHeader(aliceCookies),
                    'X-CSRF-Token': aliceCookies.vintask_csrf
                },
                body: JSON.stringify({
                    title: 'Task Updated',
                    courseId,
                    deadline: '2026-12-28',
                    status: 'IN_PROGRESS',
                    description: 'Updated desc'
                })
            });
            assert.equal(putRes.status, 200);
            assert.equal((await putRes.json()).task.title, 'Task Updated');

            // 8. Cross-user task access blocked (Bob sees 0 tasks and gets 403 on Alice's task)
            const regBob = await fetch(`${baseUrl}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: 'bob_02', name: 'Bob', password: 'Password123!' })
            });
            const bobCookies = extractCookies(regBob.headers.getSetCookie());

            const bobList = await fetch(`${baseUrl}/api/tasks`, {
                headers: { Cookie: cookieHeader(bobCookies) }
            });
            assert.equal((await bobList.json()).tasks.length, 0);

            const bobDel = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
                method: 'DELETE',
                headers: {
                    Cookie: cookieHeader(bobCookies),
                    'X-CSRF-Token': bobCookies.vintask_csrf
                }
            });
            assert.equal(bobDel.status, 403);

            // 9. Admin authorization: promote admin_test in test DB, verify admin sees & deletes Alice's task
            const regAdmin = await fetch(`${baseUrl}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: 'admin_test', name: 'Admin', password: 'Password123!' })
            });
            const adminUser = (await regAdmin.json()).user;
            await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [adminUser.id]);
            const adminCookies = extractCookies(regAdmin.headers.getSetCookie());

            const adminList = await fetch(`${baseUrl}/api/tasks`, {
                headers: { Cookie: cookieHeader(adminCookies) }
            });
            assert.equal((await adminList.json()).tasks.length, 1);

            const adminDel = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
                method: 'DELETE',
                headers: {
                    Cookie: cookieHeader(adminCookies),
                    'X-CSRF-Token': adminCookies.vintask_csrf
                }
            });
            assert.equal(adminDel.status, 200);

            // 10. Logout invalidation: Bob logs out -> subsequent /api/auth/me returns 401
            const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
                method: 'POST',
                headers: {
                    Cookie: cookieHeader(bobCookies),
                    'X-CSRF-Token': bobCookies.vintask_csrf
                }
            });
            assert.equal(logoutRes.status, 200);
            const afterLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
                headers: { Cookie: cookieHeader(bobCookies) }
            });
            assert.equal(afterLogoutMe.status, 401);

            // 11. Session expiration: expire Alice's session in DB -> /api/auth/me returns 401
            await pool.query(
                "UPDATE sessions SET expires_at = NOW() - INTERVAL '1 minute' WHERE user_id = $1",
                [aliceUser.id]
            );
            const expiredMe = await fetch(`${baseUrl}/api/auth/me`, {
                headers: { Cookie: cookieHeader(aliceCookies) }
            });
            assert.equal(expiredMe.status, 401);
        });
    } finally {
        await pool.end();
    }
});
