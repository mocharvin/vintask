import { Router } from 'express';
import { checkDatabaseHealth } from '../config/db.js';

export function createHealthRouter({ checkDb = checkDatabaseHealth } = {}) {
    const router = Router();
    router.get('/health', async (_req, res, next) => {
        try {
            const dbStatus = await checkDb();
            const isHealthy = Boolean(dbStatus && dbStatus.connected);
            res.status(isHealthy ? 200 : 503).json({
                status: isHealthy ? 'ok' : 'degraded',
                service: 'vintask-api',
                timestamp: new Date().toISOString(),
                database: isHealthy
                    ? { status: 'connected', latencyMs: dbStatus.latencyMs ?? 0 }
                    : { status: 'disconnected' }
            });
        } catch (err) {
            next(err);
        }
    });
    return router;
}
