import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';

import { env, getConfigStatus, validateProductionEnv } from './config/env.js';
import { connectDatabase, getDbStatus } from './config/db.js';
import {
  CLOUDINARY_SDK_VERSION,
  getCloudinaryStatus,
  verifyCloudinaryConnection,
} from './config/cloudinary.js';
import { ensureSuperAdminInitialized } from './services/bootstrapService.js';
import { initSockets } from './sockets/index.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import { requireDatabase, sanitizeRequest, verifyCsrfOrigin } from './middleware/security.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import homeRoutes from './routes/homeRoutes.js';
import galleryRoutes from './routes/galleryRoutes.js';
import tripRoutes from './routes/tripRoutes.js';
import vaultRoutes from './routes/vaultRoutes.js';
import {
  activityLogRouter,
  adminRouter,
  chatRouter,
  commentRouter,
  eventRouter,
  mediaRouter,
  notificationRouter,
  pollRouter,
  postRouter,
  reactionRouter,
  settingsRouter,
} from './routes/featureRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function startServer() {
  if (env.isProd) {
    const missing = validateProductionEnv();
    if (missing.length > 0) {
      console.warn(`[Startup] Production warning — missing env vars: ${missing.join(', ')}`);
    }
  }

  console.log('[Startup] Env check:', {
    mongodbConfigured: Boolean(env.mongodbUri),
    jwtConfigured: env.jwtConfigured,
    cloudinaryCredentialsPresent: env.cloudinaryConfigured,
    cloudinaryAuthStatus: getCloudinaryStatus().authStatus,
    cloudinarySdkVersion: CLOUDINARY_SDK_VERSION,
    superAdminConfigured: Boolean(env.superAdminEmail && env.superAdminPassword),
    nodeEnv: env.nodeEnv,
  });

  // Verify Cloudinary authentication at startup (never crashes server on failure; never called per upload)
  const cloudCheck = await verifyCloudinaryConnection();
  if (cloudCheck.status === 'verified') {
    console.log('[Startup] Cloudinary authentication verified via api.ping().');
  } else if (cloudCheck.status === 'not_configured') {
    console.warn('[Startup] Cloudinary credentials missing — uploads will return CLOUDINARY_NOT_CONFIGURED.');
  } else {
    console.error('[Startup] Cloudinary authentication FAILED:', {
      status: cloudCheck.status,
      errorCode: cloudCheck.errorCode,
      httpCode: cloudCheck.httpCode,
      message: cloudCheck.errorMessage,
    });
  }

  // Opt-in one-time diagnostic for environments without shell access (disabled by default)
  if (env.runCloudinaryDiagnosticOnStartup) {
    console.warn('[Startup] CLOUDINARY_RUN_DIAGNOSTIC_ON_STARTUP=true — running one-time Cloudinary diagnostic.');
    try {
      const { runCloudinaryDiagnostic } = await import('./scripts/testCloudinary.js');
      await runCloudinaryDiagnostic();
    } catch (diagErr) {
      console.error('[Startup] One-time Cloudinary diagnostic error:', diagErr?.message || 'Unknown error');
    }
  }

  const dbConnected = await connectDatabase({ force: true });
  if (dbConnected) {
    try {
      const boot = await ensureSuperAdminInitialized();
      console.log('[Bootstrap] Super Admin check:', boot);
    } catch (err) {
      console.error('[Bootstrap] Super Admin initialization error:', err.message);
    }
  } else {
    console.warn('[Startup] Server starting without active DB connection; /api/health will report status and requests will retry.');
  }

  const app = express();
  const server = http.createServer(app);

  // Respect reverse proxy headers (Render / Cloud Run / Nginx)
  app.set('trust proxy', 1);

  const allowedOrigins = new Set(
    [env.clientUrl, env.appUrl, 'http://localhost:3000', 'http://localhost:5173'].filter(Boolean)
  );

  const io = new SocketIOServer(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });
  initSockets(io);

  // Security headers (relaxed CSP only in dev for Vite/preview scripts)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false, // Allows preview iframe embedding
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(sanitizeRequest);
  app.use('/api', generalLimiter);
  app.use('/api', verifyCsrfOrigin);

  // Prevent search engine indexing across all responses
  app.use((_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  });

  // Public health & configuration status (never leaks secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'jansevasamiti-api',
      timestamp: new Date().toISOString(),
      database: getDbStatus(),
      config: getConfigStatus(),
    });
  });

  app.get('/api/config/status', (_req, res) => {
    res.json({
      success: true,
      data: getConfigStatus(),
    });
  });

  // Database-backed API routes
  app.use('/api/auth', requireDatabase, authRoutes);
  app.use('/api/users', requireDatabase, userRoutes);
  app.use('/api/home', requireDatabase, homeRoutes);
  app.use('/api/gallery', requireDatabase, galleryRoutes);
  app.use('/api/trips', requireDatabase, tripRoutes);
  app.use('/api/vault', requireDatabase, vaultRoutes);
  app.use('/api/media', requireDatabase, mediaRouter);
  app.use('/api/chat', requireDatabase, chatRouter);
  app.use('/api/posts', requireDatabase, postRouter);
  app.use('/api/comments', requireDatabase, commentRouter);
  app.use('/api/reactions', requireDatabase, reactionRouter);
  app.use('/api/polls', requireDatabase, pollRouter);
  app.use('/api/events', requireDatabase, eventRouter);
  app.use('/api/notifications', requireDatabase, notificationRouter);
  app.use('/api/settings', requireDatabase, settingsRouter);
  app.use('/api/admin', requireDatabase, adminRouter);
  app.use('/api/activity-logs', requireDatabase, activityLogRouter);

  app.use('/api/*', notFoundHandler);

  // Serve Vite dev middleware in development or built dist/ in production
  const distDir = path.join(rootDir, 'dist');
  const hasBuiltClient = fs.existsSync(path.join(distDir, 'index.html'));

  if (!env.isProd && fs.existsSync(path.join(rootDir, 'vite.config.ts'))) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: rootDir,
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (hasBuiltClient) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({ success: true, message: 'JANSEVASAMITI API running.' });
    });
  }

  app.use(errorHandler);

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[JANSEVASAMITI] Server listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[Fatal Startup Error]', err);
  process.exit(1);
});
