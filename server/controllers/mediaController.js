import { Media } from '../models/Media.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId } from '../utils/validators.js';
import { sendError } from '../utils/response.js';
import { generateSignedPrivateUrl } from '../services/cloudinaryService.js';

export async function streamAuthorizedMedia(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid media ID.', 400, 'INVALID_ID');
  }
  const media = await Media.findById(req.params.id);
  if (!media) {
    return sendError(res, 'Media not found.', 404, 'NOT_FOUND');
  }

  // Strictly block regular members from private/admin-only assets
  if (media.isPrivateAsset || media.visibility === 'admins' || media.scope === 'vault') {
    if (!isAdminOrAbove(req.user)) {
      return sendError(res, 'Forbidden: classified media.', 403, 'FORBIDDEN');
    }
  }

  const wantsThumb = req.query.thumb === '1';
  const signedUrl = generateSignedPrivateUrl(media, { expiresInSeconds: 180, thumbnail: wantsThumb });
  if (!signedUrl) {
    return sendError(res, 'Media storage unavailable.', 503, 'MEDIA_UNAVAILABLE');
  }
  return res.redirect(302, signedUrl);
}
