import { env } from '../config/env.js';
import { normalizeCloudinaryError, sanitizeCloudinaryErrorMessage } from '../services/cloudinaryService.js';

const CLOUDINARY_CODES = new Set([
  'CLOUDINARY_NOT_CONFIGURED',
  'CLOUDINARY_AUTH_FAILED',
  'CLOUDINARY_INVALID_SIGNATURE',
  'CLOUDINARY_UPLOAD_FAILED',
  'CLOUDINARY_TIMEOUT',
]);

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

  // Normalize Cloudinary errors (including any raw error carrying http_code) so we never leak 401/secrets
  let normalizedErr = err;
  if (
    !err?.isCloudinaryError &&
    !CLOUDINARY_CODES.has(err?.code) &&
    (err?.http_code !== undefined || /invalid signature/i.test(String(err?.message || '')))
  ) {
    normalizedErr = normalizeCloudinaryError(err, { scope: 'errorHandler' });
  }

  const isSafeCloudinary = Boolean(normalizedErr?.isCloudinaryError || CLOUDINARY_CODES.has(normalizedErr?.code));
  const rawStatus = Number(normalizedErr?.statusCode || normalizedErr?.status || 500);
  const statusCode = isSafeCloudinary && rawStatus === 401 ? 502 : rawStatus;

  const message =
    isSafeCloudinary || normalizedErr?.exposeMessage
      ? sanitizeCloudinaryErrorMessage(normalizedErr?.message)
      : statusCode >= 500 && env.isProd
      ? 'Internal server error.'
      : sanitizeCloudinaryErrorMessage(normalizedErr?.message || 'Internal server error.');

  if (statusCode >= 500 && !isSafeCloudinary) {
    console.error('[Server Error]', {
      name: normalizedErr?.name,
      code: normalizedErr?.code,
      statusCode,
      message: sanitizeCloudinaryErrorMessage(normalizedErr?.message),
    });
  }

  return res.status(statusCode).json({
    success: false,
    message,
    code: normalizedErr?.code || 'SERVER_ERROR',
  });
}
