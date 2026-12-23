import { ActivityLog } from '../models/ActivityLog.js';

const FORBIDDEN_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'vaultToken',
]);

function stripSecrets(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stripSecrets);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = stripSecrets(v);
  }
  return out;
}

export async function logActivity({
  req = null,
  actor,
  action,
  resourceType = '',
  resourceId = '',
  summary = '',
  metadata = {},
}) {
  if (!actor || !action) return null;
  try {
    return await ActivityLog.create({
      actor: actor._id || actor.id,
      actorEmail: actor.email || '',
      actorRole: actor.role || '',
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : '',
      summary: String(summary || '').slice(0, 400),
      ip: req?.ip || req?.headers?.['x-forwarded-for'] || '',
      userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 250),
      metadata: stripSecrets(metadata),
    });
  } catch (err) {
    console.warn('[ActivityLog] Failed to write log:', err.message);
    return null;
  }
}
