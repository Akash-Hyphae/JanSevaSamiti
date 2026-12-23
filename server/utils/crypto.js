import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const BCRYPT_ROUNDS = 12;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || typeof hash !== 'string' || !hash) {
    return false;
  }
  return bcrypt.compare(password, hash);
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function generateRandomToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
      tv: user.tokenVersion || 0,
    },
    env.jwtSecret,
    { expiresIn: env.accessTokenTtl, issuer: 'jansevasamiti' }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret, { issuer: 'jansevasamiti' });
}

export function signRefreshToken(user, sessionId) {
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      sid: String(sessionId),
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    { expiresIn: `${env.refreshTokenTtlDays}d`, issuer: 'jansevasamiti' }
  );
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, env.jwtRefreshSecret, { issuer: 'jansevasamiti' });
  if (payload.type !== 'refresh') {
    throw new Error('Invalid refresh token type.');
  }
  return payload;
}

export function signVaultUnlockToken(userId) {
  return jwt.sign(
    {
      sub: String(userId),
      scope: 'vault:unlocked',
    },
    env.jwtSecret,
    { expiresIn: `${env.vaultUnlockTtlMinutes}m`, issuer: 'jansevasamiti' }
  );
}

export function verifyVaultUnlockToken(token, expectedUserId) {
  const payload = jwt.verify(token, env.jwtSecret, { issuer: 'jansevasamiti' });
  return payload.scope === 'vault:unlocked' && String(payload.sub) === String(expectedUserId);
}

export function constantTimeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
