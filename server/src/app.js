import express from 'express';
import { createHealthRouter } from './routes/health.routes.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler.js';

/**
 * Creates a configured Express application instance.
 * @param {{ checkDb?: () => Promise<{ connected: boolean, latencyMs?: number, error?: string }> }} [options]
 */
export function createApp({ checkDb } = {}) {
    const app = express();

    app.disable('x-powered-by');
    app.use(express.json());

    app.use('/api', createHealthRouter({ checkDb }));

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}
