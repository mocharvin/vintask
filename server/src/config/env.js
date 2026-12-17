import 'dotenv/config';

/**
 * Parses and normalizes backend environment configuration.
 * @param {Record<string, string | undefined>} [source=process.env]
 */
export function loadEnv(source = process.env) {
    const port = Number(source.PORT || 3000);
    const pgPort = Number(source.PGPORT || 5432);
    const poolMax = Number(source.PGPOOL_MAX || 10);
    const idleTimeoutMillis = Number(source.PGPOOL_IDLE_TIMEOUT_MS || 30000);
    const connectionTimeoutMillis = Number(source.PGPOOL_CONNECTION_TIMEOUT_MS || 5000);

    return Object.freeze({
        nodeEnv: source.NODE_ENV || 'development',
        port: Number.isFinite(port) && port > 0 ? port : 3000,
        databaseUrl: source.DATABASE_URL || '',
        pg: Object.freeze({
            host: source.PGHOST || 'localhost',
            port: Number.isFinite(pgPort) && pgPort > 0 ? pgPort : 5432,
            database: source.PGDATABASE || 'vintask',
            user: source.PGUSER || 'postgres',
            password: source.PGPASSWORD || '',
            max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 10,
            idleTimeoutMillis: Number.isFinite(idleTimeoutMillis) ? idleTimeoutMillis : 30000,
            connectionTimeoutMillis: Number.isFinite(connectionTimeoutMillis) ? connectionTimeoutMillis : 5000
        })
    });
}

export const env = loadEnv();
