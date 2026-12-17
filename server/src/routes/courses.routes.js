import { Router } from 'express';

/**
 * Creates protected `/api/courses` routes.
 */
export function createCoursesRouter({ pool, requireAuth }) {
    const router = Router();

    router.get('/', requireAuth, async (_req, res, next) => {
        try {
            const result = await pool.query(
                `
                SELECT id, slug, name, code, color, badge, created_at, updated_at
                FROM courses
                ORDER BY name ASC
                `
            );
            return res.status(200).json({ courses: result.rows });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}
