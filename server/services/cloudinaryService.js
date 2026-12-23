import { cloudinary, isCloudinaryReady } from '../config/cloudinary.js';
import { classifyResourceType } from '../utils/validators.js';

export function ensureCloudinaryConfigured() {
  if (!isCloudinaryReady()) {
    const err = new Error(
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your server environment.'
    );
    err.statusCode = 503;
    err.code = 'CLOUDINARY_NOT_CONFIGURED';
    throw err;
  }
}

export async function uploadBufferToCloudinary(file, { scope = 'gallery', isPrivate = false } = {}) {
  ensureCloudinaryConfigured();

  const detectedType = classifyResourceType(file.mimetype);
  // Cloudinary stores audio under resource_type: 'video'
  const cloudinaryResourceType = detectedType === 'audio' ? 'video' : detectedType === 'raw' ? 'raw' : detectedType;
  const deliveryType = isPrivate ? 'authenticated' : 'upload';
  const folder = `jansevasamiti/${isPrivate ? 'vault' : scope}`;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: cloudinaryResourceType,
        type: deliveryType,
        use_filename: false,
        unique_filename: true,
        overwrite: false,
        // Never allow untrusted SVG/HTML execution via auto transform
        transformation:
          detectedType === 'image' && !isPrivate
            ? [{ quality: 'auto:good', fetch_format: 'auto' }]
            : undefined,
      },
      (error, result) => {
        if (error) return reject(error);
        const thumbnailUrl =
          isPrivate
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

        resolve({
          cloudinaryPublicId: result.public_id,
          cloudinaryType: deliveryType,
          resourceType: detectedType,
          url: isPrivate ? '' : result.secure_url,
          thumbnailUrl,
          width: result.width || 0,
          height: result.height || 0,
          duration: result.duration || 0,
          sizeBytes: result.bytes || file.size || 0,
        });
      }
    );
    uploadStream.end(file.buffer);
  });
}

export function generateSignedPrivateUrl(media, { expiresInSeconds = 300, thumbnail = false } = {}) {
  if (!media || !isCloudinaryReady()) return '';
  if (!media.isPrivateAsset && media.url) {
    return thumbnail ? media.thumbnailUrl || media.url : media.url;
  }
  const cloudinaryResourceType =
    media.resourceType === 'audio' ? 'video' : media.resourceType === 'raw' ? 'raw' : media.resourceType;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;

  const opts = {
    resource_type: cloudinaryResourceType,
    type: media.cloudinaryType || 'authenticated',
    sign_url: true,
    secure: true,
    expires_at: expiresAt,
  };
  if (thumbnail && media.resourceType === 'image') {
    opts.transformation = [{ width: 640, crop: 'limit', quality: 'auto' }];
  }
  return cloudinary.url(media.cloudinaryPublicId, opts);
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
    console.warn('[Cloudinary] Cleanup warning:', err.message);
  }
}

export function serializeMediaForClient(media, { includeSignedUrl = false } = {}) {
  if (!media) return null;
  const obj = typeof media.toObject === 'function' ? media.toObject() : { ...media };
  if (obj.isPrivateAsset) {
    if (includeSignedUrl && isCloudinaryReady()) {
      obj.url = generateSignedPrivateUrl(obj, { expiresInSeconds: 300 });
      obj.thumbnailUrl =
        obj.resourceType === 'image'
          ? generateSignedPrivateUrl(obj, { expiresInSeconds: 300, thumbnail: true })
          : '';
    } else {
      obj.url = `/api/media/${obj._id}/stream`;
      obj.thumbnailUrl = `/api/media/${obj._id}/stream?thumb=1`;
    }
  }
  return obj;
}
