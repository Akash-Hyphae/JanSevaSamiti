import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { hashPassword } from '../utils/crypto.js';

let initialized = false;

export async function ensureSuperAdminInitialized({ force = false } = {}) {
  if (initialized && !force) return { skipped: true };

  // Ensure global WebsiteSettings document exists
  await WebsiteSettings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true }
  );

  if (!env.superAdminEmail || !env.superAdminPassword) {
    console.warn('[Bootstrap] Skipping Super Admin creation: SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD not set.');
    initialized = true;
    return { created: false, reason: 'env_missing' };
  }

  if (env.superAdminPassword.length < 10) {
    console.warn('[Bootstrap] Skipping Super Admin creation: SUPER_ADMIN_PASSWORD must be at least 10 characters.');
    initialized = true;
    return { created: false, reason: 'password_too_short' };
  }

  const existing = await User.findOne({ email: env.superAdminEmail }).select('_id email role');
  if (existing) {
    initialized = true;
    return { created: false, reason: 'already_exists', email: existing.email };
  }

  const passwordHash = await hashPassword(env.superAdminPassword);
  await User.create({
    email: env.superAdminEmail,
    passwordHash,
    role: 'SUPER_ADMIN',
    isPrimarySuperAdmin: true,
    fullName: 'Super Admin',
    nickname: 'Supreme Bakchod',
    accentColor: '#CCFF00',
    mustChangePassword: true,
    suspended: false,
  });

  initialized = true;
  console.log('[Bootstrap] Initialized primary Super Admin account from environment variables.');
  return { created: true, email: env.superAdminEmail };
}
