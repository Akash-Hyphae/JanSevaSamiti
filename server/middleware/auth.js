import { User } from '../models/User.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { verifyAccessToken, verifyVaultUnlockToken } from '../utils/crypto.js';
import { isAdminOrAbove, isSuperAdmin } from '../utils/permissions.js';
import { sendError } from '../utils/response.js';

export function extractAccessToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (req.cookies?.jss_access) {
    return req.cookies.jss_access;
  }
  return null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return sendError(res, 'Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      return sendError(res, 'Session expired or invalid token.', 401, 'TOKEN_INVALID');
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return sendError(res, 'Account not found.', 401, 'USER_NOT_FOUND');
    }
    if (user.suspended) {
      return sendError(res, 'Your account has been suspended by the Super Admin.', 403, 'ACCOUNT_SUSPENDED');
    }
    if ((user.tokenVersion || 0) !== (payload.tv || 0)) {
      return sendError(res, 'Session revoked. Please log in again.', 401, 'SESSION_REVOKED');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
    }
    if (!roles.includes(req.user.role)) {
      return sendError(res, 'Forbidden: insufficient privileges.', 403, 'FORBIDDEN');
    }
    next();
  };
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return sendError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (!isAdminOrAbove(req.user)) {
    return sendError(res, 'Restricted area: Admins only.', 403, 'ADMIN_ONLY');
  }
  next();
}

export function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return sendError(res, 'Authentication required.', 401, 'AUTH_REQUIRED');
  }
  if (!isSuperAdmin(req.user)) {
    return sendError(res, 'Restricted area: Super Admin only.', 403, 'SUPER_ADMIN_ONLY');
  }
  next();
}

export async function requireVaultUnlocked(req, res, next) {
  if (!req.user || !isAdminOrAbove(req.user)) {
    return sendError(res, 'Restricted area: Admins only.', 403, 'ADMIN_ONLY');
  }
  const settings = await WebsiteSettings.findOne({ key: 'global' }).lean();
  if (settings && settings.requireVaultPasswordReentry === false) {
    return next();
  }
  const vaultToken = req.headers['x-vault-token'] || req.cookies?.jss_vault;
  if (!vaultToken) {
    return sendError(res, 'Re-enter your password to unlock the Secret Vault.', 423, 'VAULT_LOCKED');
  }
  try {
    const valid = verifyVaultUnlockToken(vaultToken, req.user._id);
    if (!valid) {
      return sendError(res, 'Vault session expired. Re-enter your password.', 423, 'VAULT_LOCKED');
    }
    next();
  } catch {
    return sendError(res, 'Vault session expired. Re-enter your password.', 423, 'VAULT_LOCKED');
  }
}

export function requirePasswordChanged(req, res, next) {
  if (req.user?.mustChangePassword) {
    return sendError(
      res,
      'You must change your initial password before accessing the app.',
      403,
      'PASSWORD_CHANGE_REQUIRED'
    );
  }
  next();
}
