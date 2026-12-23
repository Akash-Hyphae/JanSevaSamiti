import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;
let connectPromise = null;
let lastError = null;
let lastErrorCategory = null;
let lastAttemptAt = 0;

const RECONNECT_COOLDOWN_MS = 5000;

export function sanitizeDbErrorMessage(rawMessage = '') {
  return String(rawMessage || '')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, 'mongodb://[REDACTED]')
    .replace(/\/\/[^:@/\s]+:[^@/\s]+@/g, '//[REDACTED]@')
    .replace(/password\s*[=:]\s*[^\s,;]+/gi, 'password=[REDACTED]')
    .slice(0, 300);
}

export function classifyDbError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const code = err?.code || '';
  if (!env.mongodbUri) return 'MISSING_URI';
  if (msg.includes('invalid scheme') || msg.includes('uri must start with')) return 'INVALID_URI_FORMAT';
  if (msg.includes('authentication failed') || msg.includes('bad auth') || code === 18 || code === 8000) {
    return 'AUTH_FAILED';
  }
  if (msg.includes('querysrv') || msg.includes('enotfound') || msg.includes('eai_again')) {
    return 'DNS_RESOLUTION_FAILED';
  }
  if (msg.includes('ssl') || msg.includes('tls') || msg.includes('certificate')) {
    return 'TLS_ERROR';
  }
  if (
    msg.includes('server selection timed out') ||
    msg.includes('etimedout') ||
    msg.includes('econnrefused') ||
    msg.includes('whitelist') ||
    msg.includes('could not connect to any servers')
  ) {
    return 'NETWORK_OR_IP_WHITELIST';
  }
  return 'CONNECTION_ERROR';
}

function describeUriSafely(uri) {
  if (!uri) return { exists: false, scheme: null, validScheme: false };
  const match = uri.match(/^(mongodb(?:\+srv)?):\/\//i);
  const scheme = match ? match[1].toLowerCase() : null;
  return {
    exists: true,
    scheme,
    validScheme: Boolean(scheme),
  };
}

function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    lastError = null;
    lastErrorCategory = null;
    console.log(`[DB] Connected (readyState=${mongoose.connection.readyState}: connected).`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn(`[DB] Disconnected (readyState=${mongoose.connection.readyState}: disconnected).`);
  });

  mongoose.connection.on('error', (err) => {
    lastErrorCategory = classifyDbError(err);
    lastError = sanitizeDbErrorMessage(err?.message || 'Unknown MongoDB error.');
    console.error(`[DB] Error [${lastErrorCategory}]: ${lastError}`);
  });
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDbStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    configured: Boolean(env.mongodbUri),
    connected: readyState === 1,
    readyState,
    status: READY_STATE_LABELS[readyState] || 'unknown',
    error: readyState === 1 ? null : lastError,
    errorCategory: readyState === 1 ? null : lastErrorCategory,
  };
}

export async function connectDatabase({ force = false } = {}) {
  attachListeners();

  const uri = env.mongodbUri;
  const meta = describeUriSafely(uri);

  if (!meta.exists) {
    lastErrorCategory = 'MISSING_URI';
    lastError = 'MONGODB_URI is not configured in server environment variables.';
    console.warn('[DB] Diagnostic: MONGODB_URI exists=false. Set it in Secrets / .env and restart.');
    return false;
  }

  if (!meta.validScheme) {
    lastErrorCategory = 'INVALID_URI_FORMAT';
    lastError = 'MONGODB_URI must start with "mongodb://" or "mongodb+srv://".';
    console.error('[DB] Diagnostic: MONGODB_URI exists=true, validScheme=false.');
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (connectPromise) {
    return connectPromise;
  }

  const now = Date.now();
  if (!force && now - lastAttemptAt < RECONNECT_COOLDOWN_MS && lastAttemptAt > 0) {
    return false;
  }
  lastAttemptAt = now;

  console.log(`[DB] Diagnostic: MONGODB_URI exists=true, scheme=${meta.scheme}, attempting connection...`);

  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', true);

  connectPromise = (async () => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
      });
      lastError = null;
      lastErrorCategory = null;
      return true;
    } catch (err) {
      lastErrorCategory = classifyDbError(err);
      lastError = sanitizeDbErrorMessage(err?.message || 'Failed to connect to MongoDB.');
      console.error(`[DB] Connection failed [${lastErrorCategory}]: ${lastError}`);
      return false;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function ensureDatabaseConnected() {
  if (isDbConnected()) return true;
  if (!env.mongodbUri) return false;
  return connectDatabase({ force: false });
}
