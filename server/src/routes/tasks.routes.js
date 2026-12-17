import { Router } from 'express';
import {
    VALID_TASK_STATUSES,
    isValidUuid,
    isValidIsoDate
} from '../utils/security.js';
import { createRequireTaskAccess } from '../middlewares/auth.js';

/**
 * Creates protected `/api/tasks` CRUD routes with ownership & role enforcement.
 */
export function createTasksRouter({ pool, requireAuth, csrfProtection }) {
    const router = Router();
    const requireTaskAccess = createRequireTaskAccess(pool);

    router.get('/', requireAuth, async (req, res, next) => {
        try {
            const conditions = [];
            const params = [];

            if (req.user.role !== 'admin') {
                params.push(req.user.id);
                conditions.push(`t.user_id = $${params.length}`);
            }

            if (typeof req.query.courseId === 'string' && req.query.courseId.trim() !== '') {
                const courseId = req.query.courseId.trim();
                if (!isValidUuid(courseId)) {
                    return res.status(400).json({
                        error: 'Bad Request',
                        message: 'Invalid courseId query parameter.'
                    });
                }
                params.push(courseId);
                conditions.push(`t.course_id = $${params.length}`);
            }

            if (typeof req.query.status === 'string' && req.query.status.trim() !== '') {
                const status = req.query.status.trim();
                if (!VALID_TASK_STATUSES.has(status)) {
                    return res.status(400).json({
                        error: 'Bad Request',
                        message: 'Invalid status query parameter.'
                    });
                }
                params.push(status);
                conditions.push(`t.status = $${params.length}`);
            }

            if (typeof req.query.search === 'string' && req.query.search.trim() !== '') {
                params.push(`%${req.query.search.trim()}%`);
                conditions.push(
                    `(t.title ILIKE $${params.length} OR t.description ILIKE $${params.length})`
                );
            }

            const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
            const result = await pool.query(
                `
                SELECT
                    t.id,
                    t.user_id,
                    t.course_id,
                    t.title,
                    t.description,
                    TO_CHAR(t.deadline, 'YYYY-MM-DD') AS deadline,
                    t.status,
                    t.created_at,
                    t.updated_at
                FROM tasks t
                ${whereClause}
                ORDER BY t.deadline ASC, t.created_at DESC
                `,
                params
            );

            return res.status(200).json({ tasks: result.rows });
        } catch (err) {
            return next(err);
        }
    });

    router.post('/', requireAuth, csrfProtection, async (req, res, next) => {
        try {
            const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
            const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
            const deadline = typeof req.body?.deadline === 'string' ? req.body.deadline.trim() : '';
            const status = typeof req.body?.status === 'string' ? req.body.status.trim() : 'TODO';
            const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

            if (title.length < 1 || title.length > 200) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Title must be between 1 and 200 characters.'
                });
            }

            if (!isValidUuid(courseId)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Valid courseId (UUID) is required.'
                });
            }

            if (!isValidIsoDate(deadline)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Deadline must be a valid YYYY-MM-DD date.'
                });
            }

            if (!VALID_TASK_STATUSES.has(status)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Status must be TODO, IN_PROGRESS, or DONE.'
                });
            }

            const inserted = await pool.query(
                `
                INSERT INTO tasks (user_id, course_id, title, description, deadline, status)
                VALUES ($1, $2, $3, $4, $5, $6)
                RETURNING id, user_id, course_id, title, description,
                          TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
                          status, created_at, updated_at
                `,
                [req.user.id, courseId, title, description, deadline, status]
            );

            return res.status(201).json({ task: inserted.rows[0] });
        } catch (err) {
            if (err && err.code === '23503') {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Referenced course does not exist.'
                });
            }
            return next(err);
        }
    });

    router.put('/:id', requireAuth, csrfProtection, requireTaskAccess, async (req, res, next) => {
        try {
            const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
            const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
            const deadline = typeof req.body?.deadline === 'string' ? req.body.deadline.trim() : '';
            const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
            const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

            if (title.length < 1 || title.length > 200) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Title must be between 1 and 200 characters.'
                });
            }

            if (!isValidUuid(courseId)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Valid courseId (UUID) is required.'
                });
            }

            if (!isValidIsoDate(deadline)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Deadline must be a valid YYYY-MM-DD date.'
                });
            }

            if (!VALID_TASK_STATUSES.has(status)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Status must be TODO, IN_PROGRESS, or DONE.'
                });
            }

            const updated = await pool.query(
                `
                UPDATE tasks
                SET course_id = $1,
                    title = $2,
                    description = $3,
                    deadline = $4,
                    status = $5,
                    updated_at = NOW()
                WHERE id = $6
                RETURNING id, user_id, course_id, title, description,
                          TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
                          status, created_at, updated_at
                `,
                [courseId, title, description, deadline, status, req.task.id]
            );

            return res.status(200).json({ task: updated.rows[0] });
        } catch (err) {
            if (err && err.code === '23503') {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Referenced course does not exist.'
                });
            }
            return next(err);
        }
    });

    router.patch('/:id/status', requireAuth, csrfProtection, requireTaskAccess, async (req, res, next) => {
        try {
            const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
            if (!VALID_TASK_STATUSES.has(status)) {
                return res.status(400).json({
                    error: 'Bad Request',
                    message: 'Status must be TODO, IN_PROGRESS, or DONE.'
                });
            }

            const updated = await pool.query(
                `
                UPDATE tasks
                SET status = $1,
                    updated_at = NOW()
                WHERE id = $2
                RETURNING id, user_id, course_id, title, description,
                          TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
                          status, created_at, updated_at
                `,
                [status, req.task.id]
            );

            return res.status(200).json({ task: updated.rows[0] });
        } catch (err) {
            return next(err);
        }
    });

    router.delete('/:id', requireAuth, csrfProtection, requireTaskAccess, async (req, res, next) => {
        try {
            await pool.query('DELETE FROM tasks WHERE id = $1', [req.task.id]);
            return res.status(200).json({ deleted: true, id: req.task.id });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}
