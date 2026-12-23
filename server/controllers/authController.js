import { z } from 'zod';
import { User } from '../models/User.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { env } from '../config/env.js';
import {
  generateRandomToken,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  signVaultUnlockToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { logActivity } from '../services/activityLogService.js';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters.')
    .max(128, 'Password too long.'),
});

function setAuthCookies(res, accessToken, refreshToken) {
  const cookieBase = {
    httpOnly: true,
    secure: env.isProd || Boolean(env.appUrl?.startsWith('https://')),
    sameSite: env.isProd || Boolean(env.appUrl?.startsWith('https://')) ? 'none' : 'lax',
    path: '/',
  };
  if (cookieBase.sameSite === 'none') {
    cookieBase.partitioned = true;
  }
  res.cookie('jss_access', accessToken, { ...cookieBase, maxAge: 15 * 60 * 1000 });
  res.cookie('jss_refresh', refreshToken, {
    ...cookieBase,
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res) {
  const opts = {
    httpOnly: true,
    secure: env.isProd || Boolean(env.appUrl?.startsWith('https://')),
    sameSite: env.isProd || Boolean(env.appUrl?.startsWith('https://')) ? 'none' : 'lax',
    path: '/',
  };
  if (opts.sameSite === 'none') opts.partitioned = true;
  res.clearCookie('jss_access', opts);
  res.clearCookie('jss_refresh', opts);
  res.clearCookie('jss_vault', opts);
}

async function createRefreshSession(user, req, existingFamily = null) {
  const family = existingFamily || generateRandomToken(16);
  const expiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  // Create temporary placeholder hash then update with signed token hash
  const session = await RefreshSession.create({
    user: user._id,
    tokenHash: generateRandomToken(32),
    family,
    ip: req.ip || '',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
    expiresAt,
  });
  const refreshToken = signRefreshToken(user, session._id);
  const tokenHash = hashToken(refreshToken);
  session.tokenHash = tokenHash;
  await session.save();
  return { refreshToken, tokenHash, session };
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid credentials.', 400, 'VALIDATION_ERROR');
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    return sendError(res, 'Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }
  if (user.suspended) {
    return sendError(res, 'This account is suspended. Contact the Super Admin.', 403, 'ACCOUNT_SUSPENDED');
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    return sendError(res, 'Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  user.lastSeenAt = new Date();
  await user.save();

  const accessToken = signAccessToken(user);
  const { refreshToken } = await createRefreshSession(user, req);
  setAuthCookies(res, accessToken, refreshToken);

  if (isAdminOrAbove(user)) {
    await logActivity({
      req,
      actor: user,
      action: 'ADMIN_LOGIN',
      resourceType: 'User',
      resourceId: user._id,
      summary: `${user.nickname} logged in.`,
    });
  }

  return sendSuccess(res, {
    user: user.toSafeJSON(),
    accessToken,
  }, 'Entered the chaos.');
}

export async function refresh(req, res) {
  const incomingToken = req.cookies?.jss_refresh;
  if (!incomingToken) {
    return sendError(res, 'No active refresh session.', 401, 'REFRESH_MISSING');
  }

  let payload;
  try {
    payload = verifyRefreshToken(incomingToken);
  } catch {
    clearAuthCookies(res);
    return sendError(res, 'Invalid or expired refresh token.', 401, 'REFRESH_INVALID');
  }

  const incomingHash = hashToken(incomingToken);
  const session = await RefreshSession.findOne({ tokenHash: incomingHash });

  // Token reuse detection: revoke the entire session family if reused or missing
  if (!session || session.revoked) {
    if (session?.family) {
      await RefreshSession.updateMany(
        { family: session.family },
        { $set: { revoked: true, revokedAt: new Date() } }
      );
    }
    clearAuthCookies(res);
    return sendError(res, 'Session invalidated for security. Please log in again.', 401, 'REFRESH_REUSED');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.suspended) {
    session.revoked = true;
    session.revokedAt = new Date();
    await session.save();
    clearAuthCookies(res);
    return sendError(res, 'Account unavailable.', 401, 'ACCOUNT_UNAVAILABLE');
  }

  const { refreshToken: nextRefreshToken, tokenHash: nextHash } = await createRefreshSession(
    user,
    req,
    session.family
  );
  session.revoked = true;
  session.revokedAt = new Date();
  session.replacedByHash = nextHash;
  await session.save();

  const accessToken = signAccessToken(user);
  setAuthCookies(res, accessToken, nextRefreshToken);

  return sendSuccess(res, { user: user.toSafeJSON(), accessToken }, 'Session refreshed.');
}

export async function logout(req, res) {
  const incomingToken = req.cookies?.jss_refresh;
  if (incomingToken) {
    const tokenHash = hashToken(incomingToken);
    await RefreshSession.findOneAndUpdate(
      { tokenHash },
      { $set: { revoked: true, revokedAt: new Date() } }
    );
  }
  clearAuthCookies(res);
  return sendSuccess(res, null, 'Logged out cleanly.');
}

export async function logoutAll(req, res) {
  await RefreshSession.updateMany(
    { user: req.user._id, revoked: false },
    { $set: { revoked: true, revokedAt: new Date() } }
  );
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  clearAuthCookies(res);
  return sendSuccess(res, null, 'Signed out from all devices.');
}

export async function me(req, res) {
  const settings = await WebsiteSettings.findOne({ key: 'global' }).lean();
  return sendSuccess(res, { user: req.user.toSafeJSON(), settings });
}

export async function changePassword(req, res) {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid password.', 400, 'VALIDATION_ERROR');
  }

  const user = await User.findById(req.user._id).select('+passwordHash');
  const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!valid) {
    return sendError(res, 'Current password is incorrect.', 401, 'WRONG_PASSWORD');
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return sendError(res, 'New password must be different from the current password.', 400, 'SAME_PASSWORD');
  }

  user.passwordHash = await hashPassword(parsed.data.newPassword);
  user.mustChangePassword = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await RefreshSession.updateMany(
    { user: user._id, revoked: false },
    { $set: { revoked: true, revokedAt: new Date() } }
  );

  const accessToken = signAccessToken(user);
  const { refreshToken } = await createRefreshSession(user, req);
  setAuthCookies(res, accessToken, refreshToken);

  await logActivity({
    req,
    actor: user,
    action: 'PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: user._id,
    summary: `${user.nickname} updated their password.`,
  });

  return sendSuccess(res, { user: user.toSafeJSON(), accessToken }, 'Password updated successfully.');
}

export async function unlockVault(req, res) {
  const password = String(req.body?.password || '');
  if (!password) {
    return sendError(res, 'Password is required to unlock the Secret Vault.', 400, 'VALIDATION_ERROR');
  }
  const user = await User.findById(req.user._id).select('+passwordHash');
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return sendError(res, 'Access denied. Wrong password.', 401, 'INVALID_PASSWORD');
  }

  const vaultToken = signVaultUnlockToken(user._id);
  const opts = {
    httpOnly: true,
    secure: env.isProd || Boolean(env.appUrl?.startsWith('https://')),
    sameSite: env.isProd || Boolean(env.appUrl?.startsWith('https://')) ? 'none' : 'lax',
    maxAge: env.vaultUnlockTtlMinutes * 60 * 1000,
    path: '/',
  };
  if (opts.sameSite === 'none') opts.partitioned = true;
  res.cookie('jss_vault', vaultToken, opts);

  await logActivity({
    req,
    actor: user,
    action: 'VAULT_UNLOCKED',
    resourceType: 'PrivateVault',
    summary: `${user.nickname} unlocked the Secret Vault.`,
  });

  return sendSuccess(
    res,
    { vaultToken, expiresInMinutes: env.vaultUnlockTtlMinutes },
    'Secret Vault unlocked.'
  );
}
