import path from 'path';
import { cloudinary, getCloudinaryDiagnostics, isCloudinaryReady } from '../config/cloudinary.js';
import { classifyResourceType } from '../utils/validators.js';

export const CLOUDINARY_ERROR_CODES = {
  NOT_CONFIGURED: 'CLOUDINARY_NOT_CONFIGURED',
  AUTH_FAILED: 'CLOUDINARY_AUTH_FAILED',
  INVALID_SIGNATURE: 'CLOUDINARY_INVALID_SIGNATURE',
  UPLOAD_FAILED: 'CLOUDINARY_UPLOAD_FAILED',
  TIMEOUT: 'CLOUDINARY_TIMEOUT',
};

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'application/pdf': 'pdf',
};

function resolveMediaFormat(media = {}) {
  if (typeof media.format === 'string' && media.format.trim()) {
    return media.format.trim().replace(/^\./, '').toLowerCase();
  }
  if (typeof media.originalName === 'string' && media.originalName.includes('.')) {
    const ext = path.extname(media.originalName).replace(/^\./, '').toLowerCase();
    if (/^[a-z0-9]{1,8}$/.test(ext)) return ext;
  }
  if (typeof media.mimeType === 'string' && MIME_TO_EXT[media.mimeType.toLowerCase()]) {
    return MIME_TO_EXT[media.mimeType.toLowerCase()];
  }
  return '';
}

export function ensureCloudinaryConfigured() {
  if (!isCloudinaryReady()) {
    const err = new Error(
      'Media storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the server.'
    );
    err.statusCode = 503;
    err.code = CLOUDINARY_ERROR_CODES.NOT_CONFIGURED;
    err.isCloudinaryError = true;
    err.exposeMessage = true;
    throw err;
  }
}

export function buildUploadOptions({ scope = 'gallery', isPrivate = false, resourceType = 'image' } = {}) {
  // Cloudinary stores audio under resource_type: 'video'
  const cloudinaryResourceType = resourceType === 'audio' ? 'video' : resourceType === 'raw' ? 'raw' : resourceType;
  const deliveryType = isPrivate ? 'authenticated' : 'upload';
  const folder = `jansevasamiti/${isPrivate ? 'vault' : scope}`;

  // Let the official Cloudinary SDK generate timestamp & signature automatically.
  // Automatic quality/format optimization (f_auto, q_auto) is applied on delivery URLs, not incoming uploads.
  return {
    folder,
    resource_type: cloudinaryResourceType,
    type: deliveryType,
    use_filename: false,
    unique_filename: true,
    overwrite: false,
  };
}

export function sanitizeCloudinaryErrorMessage(rawMessage = '') {
  return String(rawMessage || 'Cloudinary upload failed.')
    .replace(/Invalid Signature\s+[a-f0-9]+/gi, 'Invalid Signature [REDACTED]')
    .replace(/String to sign\s*-\s*['"][^'"]*['"]\.?/gi, 'String to sign - [REDACTED].')
    .replace(/api_secret=[^&\s]+/gi, 'api_secret=[REDACTED]')
    .replace(/api_key=[^&\s]+/gi, 'api_key=[REDACTED]')
    .replace(/signature=[^&\s]+/gi, 'signature=[REDACTED]')
    .replace(/cloudinary:\/\/[^\s]+/gi, 'cloudinary://[REDACTED]')
    .trim();
}

export function normalizeCloudinaryError(error, context = {}) {
  if (error?.isCloudinaryError) return error;

  const httpCode = Number(error?.http_code || error?.error?.http_code || error?.statusCode || 0);
  const rawMessage = String(error?.message || error?.error?.message || 'Cloudinary upload failed.');
  const safeMessage = sanitizeCloudinaryErrorMessage(rawMessage);

  const isTimeout =
    error?.code === CLOUDINARY_ERROR_CODES.TIMEOUT ||
    error?.code === 'ETIMEDOUT' ||
    error?.code === 'ESOCKETTIMEDOUT' ||
    /timed out|timeout/i.test(rawMessage) ||
    httpCode === 499 ||
    httpCode === 504;

  const isInvalidSignature = /invalid signature/i.test(rawMessage);
  const isAuthFailed =
    !isInvalidSignature &&
    (httpCode === 401 || /unknown api key|invalid api|must supply api_key|unauthorized|authentication failed/i.test(rawMessage));

  let code = CLOUDINARY_ERROR_CODES.UPLOAD_FAILED;
  let statusCode = 502;
  let clientMessage = 'Media upload failed due to a storage service error. Please try again.';

  if (isTimeout) {
    code = CLOUDINARY_ERROR_CODES.TIMEOUT;
    statusCode = 503;
    clientMessage = 'Media upload timed out while contacting storage. Please try again.';
  } else if (isInvalidSignature) {
    code = CLOUDINARY_ERROR_CODES.INVALID_SIGNATURE;
    statusCode = 502;
    clientMessage =
      'Media storage rejected the upload signature. Verify Cloudinary API credentials on the server and redeploy.';
  } else if (isAuthFailed) {
    code = CLOUDINARY_ERROR_CODES.AUTH_FAILED;
    statusCode = 502;
    clientMessage =
      'Media storage authentication failed. Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the server.';
  } else if (httpCode >= 400 && httpCode < 500 && httpCode !== 401) {
    code = CLOUDINARY_ERROR_CODES.UPLOAD_FAILED;
    statusCode = 400;
    clientMessage = safeMessage || 'Media file was rejected by storage.';
  }

  // Never return raw 401 to the frontend API client (401 triggers user JWT refresh/logout).
  const err = new Error(clientMessage);
  err.statusCode = statusCode;
  err.code = code;
  err.isCloudinaryError = true;
  err.exposeMessage = true;
  err.cloudinaryHttpCode = httpCode || undefined;

  console.error('[Cloudinary Upload Error]', {
    code: err.code,
    statusCode: err.statusCode,
    cloudinaryHttpCode: httpCode || null,
    isInvalidSignature,
    message: safeMessage,
    scope: context.scope || 'unknown',
    isPrivate: Boolean(context.isPrivate),
    resourceType: context.resourceType || 'unknown',
    deliveryType: context.deliveryType || 'unknown',
    diagnostics: getCloudinaryDiagnostics(),
  });

  return err;
}

// Backwards-compatible alias
export const formatCloudinaryUploadError = normalizeCloudinaryError;

export async function uploadBufferToCloudinary(file, { scope = 'gallery', isPrivate = false, timeoutMs = 60000 } = {}) {
  ensureCloudinaryConfigured();

  if (!file?.buffer || file.buffer.length === 0) {
    const err = new Error('Uploaded file buffer is empty.');
    err.statusCode = 400;
    err.code = 'EMPTY_FILE';
    throw err;
  }

  const detectedType = classifyResourceType(file.mimetype);
  const uploadOptions = buildUploadOptions({ scope, isPrivate, resourceType: detectedType });
  const errorContext = {
    scope,
    isPrivate,
    resourceType: uploadOptions.resource_type,
    deliveryType: uploadOptions.type,
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;

    const fail = (rawErr) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(normalizeCloudinaryError(rawErr, errorContext));
    };

    const succeed = (payload) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(payload);
    };

    let uploadStream;
    try {
      uploadStream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
        if (error) return fail(error);
        if (!result || !result.public_id) {
          return fail(new Error('Cloudinary returned an empty or incomplete upload result (missing public_id).'));
        }

        const thumbnailUrl = isPrivate
          ? ''
          : detectedType === 'image'
          ? cloudinary.url(result.public_id, {
              resource_type: 'image',
              secure: true,
              transformation: [{ width: 640, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
            })
          : detectedType === 'video'
          ? cloudinary.url(result.public_id, {
              resource_type: 'video',
              format: 'jpg',
              secure: true,
              transformation: [{ width: 640, crop: 'limit', start_offset: 'auto' }],
            })
          : '';

        succeed({
          cloudinaryPublicId: result.public_id,
          cloudinaryType: uploadOptions.type,
          resourceType: detectedType,
          url: isPrivate ? '' : result.secure_url || '',
          thumbnailUrl,
          width: result.width || 0,
          height: result.height || 0,
          duration: result.duration || 0,
          sizeBytes: result.bytes || file.size || 0,
        });
      });

      uploadStream.on('error', (streamErr) => {
        fail(streamErr);
      });

      timer = setTimeout(() => {
        const timeoutErr = new Error(`Cloudinary upload timed out after ${timeoutMs}ms.`);
        timeoutErr.code = CLOUDINARY_ERROR_CODES.TIMEOUT;
        try {
          uploadStream.destroy(timeoutErr);
        } catch {
          // Ignore stream teardown errors
        }
        fail(timeoutErr);
      }, timeoutMs);

      uploadStream.end(file.buffer);
    } catch (syncErr) {
      fail(syncErr);
    }
  });
}

/**
 * Generates an expiring authenticated delivery URL where Cloudinary ACTUALLY enforces expires_at.
 * Note: cloudinary.url({ sign_url: true, expires_at }) ignores expires_at on standard plans;
 * cloudinary.utils.private_download_url() signs and enforces expires_at server-side.
 */
export function generateSignedPrivateUrl(media, { expiresInSeconds = 300 } = {}) {
  if (!media || !isCloudinaryReady()) return '';
  if (!media.isPrivateAsset && media.url) {
    return media.url;
  }
  if (!media.cloudinaryPublicId) return '';

  const cloudinaryResourceType =
    media.resourceType === 'audio' ? 'video' : media.resourceType === 'raw' ? 'raw' : media.resourceType;
  const expiresAt = Math.floor(Date.now() / 1000) + Math.max(30, Number(expiresInSeconds) || 300);
  const format = resolveMediaFormat(media);

  return cloudinary.utils.private_download_url(media.cloudinaryPublicId, format, {
    resource_type: cloudinaryResourceType,
    type: media.cloudinaryType || 'authenticated',
    expires_at: expiresAt,
    attachment: false,
  });
}

export async function deleteFromCloudinary(media) {
  if (!media?.cloudinaryPublicId || !isCloudinaryReady()) return;
  const cloudinaryResourceType =
    media.resourceType === 'audio' ? 'video' : media.resourceType === 'raw' ? 'raw' : media.resourceType;
  try {
    await cloudinary.uploader.destroy(media.cloudinaryPublicId, {
      resource_type: cloudinaryResourceType,
      type: media.cloudinaryType || 'upload',
      invalidate: true,
    });
  } catch (err) {
    console.warn('[Cloudinary] Cleanup warning:', sanitizeCloudinaryErrorMessage(err.message));
  }
}

export function serializeMediaForClient(media, { includeSignedUrl = false } = {}) {
  if (!media) return null;
  const obj = typeof media.toObject === 'function' ? media.toObject() : { ...media };
  if (obj.isPrivateAsset) {
    if (includeSignedUrl && isCloudinaryReady()) {
      const signed = generateSignedPrivateUrl(obj, { expiresInSeconds: 300 });
      obj.url = signed;
      obj.thumbnailUrl = obj.resourceType === 'image' ? signed : '';
    } else {
      obj.url = `/api/media/${obj._id}/stream`;
      obj.thumbnailUrl = `/api/media/${obj._id}/stream?thumb=1`;
    }
  }
  return obj;
}
