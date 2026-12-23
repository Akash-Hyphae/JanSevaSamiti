import dotenv from 'dotenv';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

// Ephemeral fallback strictly prevents crashes during preview before secrets are set.
// Production startup validation rejects missing JWT secrets below.
const ephemeralAccessSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRefreshSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv,
  isProd,
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralAccessSecret,
  jwtRefreshSecret: (process.env.JWT_REFRESH_SECRET || '').trim() || ephemeralRefreshSecret,
  jwtConfigured: Boolean((process.env.JWT_SECRET || '').trim() && (process.env.JWT_REFRESH_SECRET || '').trim()),
  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  },
  cloudinaryConfigured: Boolean(
    (process.env.CLOUDINARY_CLOUD_NAME || '').trim() &&
      (process.env.CLOUDINARY_API_KEY || '').trim() &&
      (process.env.CLOUDINARY_API_SECRET || '').trim()
  ),
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:3000').trim(),
  appUrl: (process.env.APP_URL || '').trim(),
  superAdminEmail: (process.env.SUPER_ADMIN_EMAIL || 'akash99akkiii@gmail.com').trim().toLowerCase(),
  superAdminPassword: process.env.SUPER_ADMIN_PASSWORD || '',
  accessTokenTtl: '15m',
  refreshTokenTtlDays: 7,
  vaultUnlockTtlMinutes: 15,
};

export function getConfigStatus() {
  return {
    mongodbConfigured: Boolean(env.mongodbUri),
    cloudinaryConfigured: env.cloudinaryConfigured,
    jwtConfigured: env.jwtConfigured,
    superAdminConfigured: Boolean(env.superAdminEmail && env.superAdminPassword),
    nodeEnv: env.nodeEnv,
  };
}

export function validateProductionEnv() {
  const missing = [];
  if (!env.mongodbUri) missing.push('MONGODB_URI');
  if (!env.jwtConfigured) {
    if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');
    if (!process.env.JWT_REFRESH_SECRET) missing.push('JWT_REFRESH_SECRET');
  }
  if (!env.cloudinaryConfigured) {
    if (!env.cloudinary.cloudName) missing.push('CLOUDINARY_CLOUD_NAME');
    if (!env.cloudinary.apiKey) missing.push('CLOUDINARY_API_KEY');
    if (!env.cloudinary.apiSecret) missing.push('CLOUDINARY_API_SECRET');
  }
  return missing;
}
