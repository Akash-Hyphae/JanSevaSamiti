import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import { ensureSuperAdminInitialized } from '../services/bootstrapService.js';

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

  const ok = await connectDatabase({ force: true });
  if (!ok) {
    console.error('[Init] Failed to connect to MongoDB.');
    process.exit(1);
  }

  const result = await ensureSuperAdminInitialized({ force: true });
  console.log('[Init] Result:', result);

  await mongoose.disconnect();
  process.exit(0);
}

initSuperAdmin().catch((err) => {
  console.error('[Init] Fatal error:', err.message);
  process.exit(1);
});
