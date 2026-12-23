import mongoose from 'mongoose';

export function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

export function sanitizeNoSqlObject(input) {
  if (Array.isArray(input)) {
    return input.map(sanitizeNoSqlObject);
  }
  if (input && typeof input === 'object') {
    const clean = {};
    for (const [key, value] of Object.entries(input)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      clean[key] = sanitizeNoSqlObject(value);
    }
    return clean;
  }
  return input;
}

export function sanitizeSafeUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function escapeRegex(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeString(val, maxLength = 5000) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLength);
}

// Lightweight magic-byte inspection to validate real uploaded file contents
const SIGNATURES = [
  { mime: 'image/jpeg', ext: ['jpg', 'jpeg'], check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: ['png'], check: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/gif', ext: ['gif'], check: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 },
  { mime: 'image/webp', ext: ['webp'], check: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
  { mime: 'video/mp4', ext: ['mp4', 'm4v'], check: (b) => b.subarray(4, 8).toString('ascii') === 'ftyp' },
  { mime: 'video/webm', ext: ['webm'], check: (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  { mime: 'audio/webm', ext: ['webm'], check: (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  { mime: 'audio/mpeg', ext: ['mp3'], check: (b) => (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { mime: 'audio/ogg', ext: ['ogg'], check: (b) => b.subarray(0, 4).toString('ascii') === 'OggS' },
  { mime: 'audio/wav', ext: ['wav'], check: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WAVE' },
  { mime: 'application/pdf', ext: ['pdf'], check: (b) => b.subarray(0, 4).toString('ascii') === '%PDF' },
];

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'audio/mp4',
  'application/pdf',
  'text/plain',
]);

export function verifyFileMagicBytes(buffer, declaredMime) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return declaredMime === 'text/plain' && Buffer.isBuffer(buffer) && buffer.length > 0;
  }
  if (!ALLOWED_MIME_TYPES.has(declaredMime)) return false;
  if (declaredMime === 'text/plain') {
    // Reject obvious binary/null bytes
    return !buffer.subarray(0, 512).includes(0x00);
  }
  if (declaredMime === 'video/quicktime' || declaredMime === 'audio/mp4') {
    return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (declaredMime === 'audio/mp3') {
    return SIGNATURES.find((s) => s.mime === 'audio/mpeg').check(buffer);
  }
  const match = SIGNATURES.find((s) => s.mime === declaredMime);
  return match ? match.check(buffer) : false;
}

export function classifyResourceType(mime) {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'raw';
}

export function sanitizeUserPublic(user) {
  if (!user) return null;
  const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.passwordHash;
  delete obj.tokenVersion;
  delete obj.__v;
  return obj;
}
