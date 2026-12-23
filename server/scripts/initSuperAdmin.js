import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { hashPassword } from '../utils/crypto.js';

async function initSuperAdmin() {
  if (!env.mongodbUri) {
    console.error('[Init] ERROR: MONGODB_URI is not set.');
    process.exit(1);
  }
  if (!env.superAdminEmail) {
    console.error('[Init] ERROR: SUPER_ADMIN_EMAIL is not set.');
    process.exit(1);
  }
  if (!env.superAdminPassword || env.superAdminPassword.length < 10) {
    console.error('[Init] ERROR: SUPER_ADMIN_PASSWORD must be set in env and at least 10 characters long.');
    process.exit(1);
  }

  const ok = await connectDatabase();
  if (!ok) {
    console.error('[Init] Failed to connect to MongoDB.');
    process.exit(1);
  }

  // Ensure global WebsiteSettings document exists
  await WebsiteSettings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true }
  );

  const existing = await User.findOne({ email: env.superAdminEmail });
  if (existing) {
    console.log(`[Init] Super Admin account already exists for ${env.superAdminEmail}. No changes made.`);
  } else {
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
    console.log(`[Init] Created primary Super Admin account (${env.superAdminEmail}) with mustChangePassword=true.`);
  }

  await mongoose.disconnect();
  process.exit(0);
}

initSuperAdmin().catch((err) => {
  console.error('[Init] Fatal error:', err.message);
  process.exit(1);
});
