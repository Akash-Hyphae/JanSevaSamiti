import dotenv from 'dotenv';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load local .env files when present (never overrides runtime-injected secrets like AI Studio or Render)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// Ephemeral fallback strictly prevents crashes during preview before secrets are set.
// Production startup validation rejects missing JWT secrets below.
const ephemeralAccessSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRefreshSecret = crypto.randomBytes(32).toString('hex');

function cleanEnvValue(raw) {
  if (typeof raw !== 'string') return '';
  let val = raw.trim();
  // Strip accidental matching surrounding quotes pasted into secret panels
  if (
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

export function getMongodbUri() {
  return cleanEnvValue(process.env.MONGODB_URI);
}

export const env = {
  get port() {
    return Number(process.env.PORT) || 3000;
  },
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get isProd() {
    return (process.env.NODE_ENV || 'development') === 'production';
  },
  get mongodbUri() {
    return getMongodbUri();
  },
  get jwtSecret() {
    return cleanEnvValue(process.env.JWT_SECRET) || ephemeralAccessSecret;
  },
  get jwtRefreshSecret() {
    return cleanEnvValue(process.env.JWT_REFRESH_SECRET) || ephemeralRefreshSecret;
  },
  get jwtConfigured() {
    return Boolean(cleanEnvValue(process.env.JWT_SECRET) && cleanEnvValue(process.env.JWT_REFRESH_SECRET));
  },
  get cloudinary() {
    return {
      cloudName: cleanEnvValue(process.env.CLOUDINARY_CLOUD_NAME),
      apiKey: cleanEnvValue(process.env.CLOUDINARY_API_KEY),
      apiSecret: cleanEnvValue(process.env.CLOUDINARY_API_SECRET),
    };
  },
  get cloudinaryConfigured() {
    return Boolean(
      cleanEnvValue(process.env.CLOUDINARY_CLOUD_NAME) &&
        cleanEnvValue(process.env.CLOUDINARY_API_KEY) &&
        cleanEnvValue(process.env.CLOUDINARY_API_SECRET)
    );
  },
  get clientUrl() {
    return cleanEnvValue(process.env.CLIENT_URL) || 'http://localhost:3000';
  },
  get appUrl() {
    return cleanEnvValue(process.env.APP_URL);
  },
  get superAdminEmail() {
    return (cleanEnvValue(process.env.SUPER_ADMIN_EMAIL) || 'akash99akkiii@gmail.com').toLowerCase();
  },
  get superAdminPassword() {
    return process.env.SUPER_ADMIN_PASSWORD || '';
  },
  get runCloudinaryDiagnosticOnStartup() {
    return cleanEnvValue(process.env.CLOUDINARY_RUN_DIAGNOSTIC_ON_STARTUP).toLowerCase() === 'true';
  },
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
    if (!cleanEnvValue(process.env.JWT_SECRET)) missing.push('JWT_SECRET');
    if (!cleanEnvValue(process.env.JWT_REFRESH_SECRET)) missing.push('JWT_REFRESH_SECRET');
  }
  if (!env.cloudinaryConfigured) {
    if (!env.cloudinary.cloudName) missing.push('CLOUDINARY_CLOUD_NAME');
    if (!env.cloudinary.apiKey) missing.push('CLOUDINARY_API_KEY');
    if (!env.cloudinary.apiSecret) missing.push('CLOUDINARY_API_SECRET');
  }
  return missing;
}
