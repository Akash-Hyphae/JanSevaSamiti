import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.name === 'MulterError') {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({
      success: false,
      message: err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds maximum allowed upload size.' : err.message,
      code: err.code || 'UPLOAD_ERROR',
    });
  }

  if (err?.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: Object.values(err.errors || {}).map((e) => e.message).join(', ') || 'Validation failed.',
      code: 'VALIDATION_ERROR',
    });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      message: `A record with that ${field} already exists.`,
      code: 'DUPLICATE_KEY',
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid resource identifier.',
      code: 'INVALID_ID',
    });
  }

  const statusCode = err?.statusCode || err?.status || 500;
  const message = statusCode >= 500 && env.isProd ? 'Internal server error.' : err?.message || 'Internal server error.';
  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }
  return res.status(statusCode).json({
    success: false,
    message,
    code: err?.code || 'SERVER_ERROR',
  });
}
