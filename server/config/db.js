import mongoose from 'mongoose';
import { env } from './env.js';

let connected = false;
let lastError = null;

export function isDbConnected() {
  return connected && mongoose.connection.readyState === 1;
}

export function getDbStatus() {
  return {
    configured: Boolean(env.mongodbUri),
    connected: isDbConnected(),
    error: lastError,
  };
}

export async function connectDatabase() {
  if (!env.mongodbUri) {
    lastError = 'MONGODB_URI is not configured.';
    console.warn('[DB] MONGODB_URI not set. API routes requiring MongoDB will return 503 CONFIG_REQUIRED.');
    return false;
  }

  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', true);

  mongoose.connection.on('connected', () => {
    connected = true;
    lastError = null;
    console.log('[DB] Connected to MongoDB.');
  });

  mongoose.connection.on('disconnected', () => {
    connected = false;
    console.warn('[DB] Disconnected from MongoDB.');
  });

  mongoose.connection.on('error', (err) => {
    connected = false;
    lastError = err.message;
    console.error('[DB] Connection error:', err.message);
  });

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 10,
    });
    connected = true;
    lastError = null;
    return true;
  } catch (err) {
    connected = false;
    lastError = err.message;
    console.error('[DB] Failed to connect to MongoDB:', err.message);
    return false;
  }
}
