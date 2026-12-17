import express from 'express';
import { getPool } from './config/db.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createCoursesRouter } from './routes/courses.routes.js';
import { createTasksRouter } from './routes/tasks.routes.js';
import { createRequireAuth } from './middlewares/auth.js';
import { createCsrfProtection, createOriginValidation } from './middlewares/csrf.js';
import { createLoginRateLimiter } from './middlewares/rateLimit.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler.js';

/**
 * Creates a configured Express application instance.
 */
export function createApp({
    pool,
    checkDb,
    allowedOrigins = [],
    loginRateLimitOptions,
    sessionTtlMs
} = {}) {
    const app = express();
    const dbPool = pool || getPool();
    const requireAuth = createRequireAuth(dbPool);
    const originValidation = createOriginValidation({ allowedOrigins });
    const csrfProtection = createCsrfProtection({ allowedOrigins });
    const loginRateLimiter = createLoginRateLimiter(loginRateLimitOptions);

    app.disable('x-powered-by');
    app.use(express.json({ limit: '100kb' }));
    app.use('/api', originValidation);

    app.use('/api', createHealthRouter({ checkDb }));
    app.use(
        '/api/auth',
        createAuthRouter({
            pool: dbPool,
            requireAuth,
            csrfProtection,
            loginRateLimiter,
            sessionTtlMs
        })
    );
    app.use('/api/courses', createCoursesRouter({ pool: dbPool, requireAuth }));
    app.use('/api/tasks', createTasksRouter({ pool: dbPool, requireAuth, csrfProtection }));

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}
