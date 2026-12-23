import { isDbConnected } from '../config/db.js';
import { getConfigStatus } from '../config/env.js';
import { sanitizeNoSqlObject } from '../utils/validators.js';
import { sendError } from '../utils/response.js';

export function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeNoSqlObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeNoSqlObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeNoSqlObject(req.params);
  }
  next();
}

export function privateNoStore(_req, res, next) {
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
}

export function verifyCsrfOrigin(req, res, next) {
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return next();

  // If authenticated purely via Bearer header, CSRF isn't applicable
  const authHeader = req.headers.authorization || '';
  const hasCookieAuth = Boolean(req.cookies?.jss_refresh || req.cookies?.jss_access);
  if (!hasCookieAuth || authHeader.startsWith('Bearer ')) {
    return next();
  }

  // Require custom X-Requested-With header or matching Origin/Referer
  if (req.headers['x-requested-with'] === 'JANSEVASAMITI') {
    return next();
  }

  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return next();
    } catch {
      return sendError(res, 'Invalid Origin header.', 403, 'CSRF_INVALID_ORIGIN');
    }
  }
  return sendError(res, 'Cross-origin request blocked.', 403, 'CSRF_BLOCKED');
}

export function requireDatabase(_req, res, next) {
  if (!isDbConnected()) {
    return sendError(
      res,
      'MongoDB is not connected. Configure MONGODB_URI in your server environment variables and restart the server.',
      503,
      'CONFIG_REQUIRED',
      getConfigStatus()
    );
  }
  next();
}
