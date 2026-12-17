export function notFoundHandler(req, res) {
    res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.originalUrl} not found`
    });
}

export function errorHandler(err, _req, res, _next) {
    const statusCode = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
    res.status(statusCode).json({
        error: statusCode >= 500 ? 'Internal Server Error' : 'Request Error',
        message: statusCode >= 500 ? 'An unexpected server error occurred.' : err.message
    });
}
