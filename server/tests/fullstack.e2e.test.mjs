import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

import { createApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedCourses } from '../src/db/seed.js';

const { Pool } = pg;

function validateTestDatabaseUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') {
        return null;
    }
    const parsed = new URL(rawUrl);
    const dbName = parsed.pathname.replace(/^\//, '').trim();
    if (!dbName || !/(^|[_-])test$/i.test(dbName) || dbName.toLowerCase() === 'vintask') {
        throw new Error(`Refusing destructive tests against non-test database "${dbName}".`);
    }
    return rawUrl;
}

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

test('Full-stack E2E [Real DB]: Same-origin client serving, two accounts, task isolation, CRUD, and refresh persistence', async (t) => {
    const testDbUrl = validateTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    if (!testDbUrl) {
        t.skip('TEST_DATABASE_URL is not set; skipping full-stack E2E test.');
        return;
    }

    const pool = new Pool({ connectionString: testDbUrl });
    let server;

    try {
        const identity = await pool.query('SELECT current_database() AS db, current_user AS usr');
        const connectedDb = identity.rows[0]?.db || '';
        const connectedUser = identity.rows[0]?.usr || '';
        if (!/(^|[_-])test$/i.test(connectedDb) || connectedDb.toLowerCase() === 'vintask') {
            throw new Error(`Unsafe connected database "${connectedDb}".`);
        }
        if (connectedUser.toLowerCase() === 'postgres' || !/test/i.test(connectedUser)) {
            throw new Error(`Refusing E2E test under non-test role "${connectedUser}".`);
        }

        await runMigrations(pool);
        await pool.query('TRUNCATE TABLE sessions, tasks, users RESTART IDENTITY CASCADE');
        await seedCourses(pool);

        const app = createApp({ pool, checkDb: async () => ({ connected: true, latencyMs: 1 }) });
        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const baseUrl = `http://127.0.0.1:${server.address().port}`;

        // 1. Same-origin Express serves client/index.html & client/js/main.js
        const htmlRes = await fetch(`${baseUrl}/`);
        assert.equal(htmlRes.status, 200);
        const htmlText = await htmlRes.text();
        assert.match(htmlText, /VinTask/);

        const jsRes = await fetch(`${baseUrl}/js/main.js`);
        assert.equal(jsRes.status, 200);

        // 2. Register two separate user accounts
        const regA = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'alice_e2e', name: 'Alice E2E', password: 'Password123!' })
        });
        assert.equal(regA.status, 201);
        const aliceCookies = extractCookies(regA.headers.getSetCookie());

        const regB = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'bob_e2e', name: 'Bob E2E', password: 'Password123!' })
        });
        assert.equal(regB.status, 201);
        const bobCookies = extractCookies(regB.headers.getSetCookie());

        // 3. Alice loads courses and creates a task
        const coursesRes = await fetch(`${baseUrl}/api/courses`, {
            headers: { Cookie: cookieHeader(aliceCookies) }
        });
        const { courses } = await coursesRes.json();
        assert.equal(courses.length, 9);

        const createRes = await fetch(`${baseUrl}/api/tasks`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieHeader(aliceCookies),
                'X-CSRF-Token': aliceCookies.vintask_csrf
            },
            body: JSON.stringify({
                title: 'Laporan Jarkom',
                courseId: courses[0].id,
                deadline: '2026-12-30',
                status: 'TODO',
                description: 'Wireshark capture'
            })
        });
        assert.equal(createRes.status, 201);
        const { task } = await createRes.json();

        // 4. Isolation: Bob sees 0 tasks
        const bobTasksRes = await fetch(`${baseUrl}/api/tasks`, {
            headers: { Cookie: cookieHeader(bobCookies) }
        });
        assert.equal((await bobTasksRes.json()).tasks.length, 0);

        // 5. Persistence after simulated refresh (auth/me + courses + tasks with Alice's cookie)
        const refreshMe = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: cookieHeader(aliceCookies) }
        });
        assert.equal(refreshMe.status, 200);
        assert.equal((await refreshMe.json()).user.username, 'alice_e2e');

        const refreshTasks = await fetch(`${baseUrl}/api/tasks`, {
            headers: { Cookie: cookieHeader(aliceCookies) }
        });
        const { tasks } = await refreshTasks.json();
        assert.equal(tasks.length, 1);
        assert.equal(tasks[0].id, task.id);
        assert.equal(tasks[0].title, 'Laporan Jarkom');
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await pool.end();
    }
});
