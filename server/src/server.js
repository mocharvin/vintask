import { createApp } from './app.js';
import { env } from './config/env.js';
import { closePool } from './config/db.js';

const app = createApp();

const server = app.listen(env.port, () => {
    console.log(`VinTask API listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal) {
    console.log(`Received ${signal}. Closing HTTP server and PostgreSQL pool...`);
    server.close(async () => {
        await closePool();
        process.exit(0);
    });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
