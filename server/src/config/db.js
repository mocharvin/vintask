import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

let poolInstance = null;

/**
 * Builds pg.Pool configuration from normalized environment settings.
 * @param {typeof env} [config=env]
 */
export function buildPoolConfig(config = env) {
    const base = {
        max: config.pg.max,
        idleTimeoutMillis: config.pg.idleTimeoutMillis,
        connectionTimeoutMillis: config.pg.connectionTimeoutMillis
    };

    if (config.databaseUrl) {
        return {
            ...base,
            connectionString: config.databaseUrl
        };
    }

    return {
        ...base,
        host: config.pg.host,
        port: config.pg.port,
        database: config.pg.database,
        user: config.pg.user,
        password: config.pg.password
    };
}

/**
 * Returns the shared PostgreSQL connection pool (lazy-initialized).
 */
export function getPool() {
    if (!poolInstance) {
        poolInstance = new Pool(buildPoolConfig(env));
    }
    return poolInstance;
}

/**
 * Executes a parameterized SQL query against the shared pool.
 * @param {string} text
 * @param {unknown[]} [params]
 */
export function query(text, params = []) {
    return getPool().query(text, params);
}

/**
 * Checks PostgreSQL connectivity with a lightweight `SELECT 1` probe.
 * @returns {Promise<{ connected: boolean, latencyMs?: number, error?: string }>}
 */
export async function checkDatabaseHealth() {
    const started = Date.now();
    try {
        await query('SELECT 1');
        return {
            connected: true,
            latencyMs: Date.now() - started
        };
    } catch (error) {
        return {
            connected: false,
            error: error instanceof Error ? error.message : 'Database connection failed'
        };
    }
}

/**
 * Gracefully closes the shared PostgreSQL pool.
 */
export async function closePool() {
    if (poolInstance) {
        const current = poolInstance;
        poolInstance = null;
        await current.end();
    }
}
