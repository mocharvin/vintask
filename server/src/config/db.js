import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;
let poolInstance = null;

export function buildPoolConfig(config = env) {
    const base = {
        max: config.pg.max,
        idleTimeoutMillis: config.pg.idleTimeoutMillis,
        connectionTimeoutMillis: config.pg.connectionTimeoutMillis
    };
    if (config.databaseUrl) {
        return { ...base, connectionString: config.databaseUrl };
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

export function getPool() {
    if (!poolInstance) {
        poolInstance = new Pool(buildPoolConfig(env));
    }
    return poolInstance;
}

export function query(text, params = []) {
    return getPool().query(text, params);
}

export async function checkDatabaseHealth() {
    const started = Date.now();
    try {
        await query('SELECT 1');
        return { connected: true, latencyMs: Date.now() - started };
    } catch (error) {
        return { connected: false, error: error instanceof Error ? error.message : 'Database connection failed' };
    }
}

export async function closePool() {
    if (poolInstance) {
        const current = poolInstance;
        poolInstance = null;
        await current.end();
    }
}
