import { PrivateFolder } from '../models/PrivateFolder.js';
import { Media } from '../models/Media.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import {
  deleteFromCloudinary,
  serializeMediaForClient,
  uploadBufferToCloudinary,
} from '../services/cloudinaryService.js';
import { logActivity } from '../services/activityLogService.js';

export async function listPrivateFolders(_req, res) {
  const folders = await PrivateFolder.find({})
    .populate('coverMedia')
    .sort({ order: 1, createdAt: -1 })
    .lean();

  const counts = await Media.aggregate([
    { $match: { scope: 'vault', visibility: 'admins' } },
    { $group: { _id: '$folderId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return sendSuccess(
    res,
    folders.map((f) => ({
      ...f,
      mediaCount: countMap.get(String(f._id)) || 0,
      coverMedia: f.coverMedia ? serializeMediaForClient(f.coverMedia, { includeSignedUrl: true }) : null,
    }))
  );
}

export async function getPrivateFolderDetail(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  const folder = await PrivateFolder.findById(req.params.id).lean();
  if (!folder) return sendError(res, 'Classified folder not found.', 404, 'NOT_FOUND');

  const items = await Media.find({ scope: 'vault', folderId: folder._id, visibility: 'admins' })
    .populate('uploadedBy', 'fullName nickname')
    .sort({ order: 1, createdAt: -1 })
    .lean();

  // Short-lived signed Cloudinary URLs (5 minutes)
  const media = items.map((m) => serializeMediaForClient(m, { includeSignedUrl: true }));
  return sendSuccess(res, { folder, media });
}

export async function createPrivateFolder(req, res) {
  const title = sanitizeString(req.body?.title, 100);
  if (!title) return sendError(res, 'Folder title is required.', 400, 'VALIDATION_ERROR');

  const allowedLevels = ['CONFIDENTIAL', 'TOP SECRET', 'EYES ONLY'];
  const classificationLevel = allowedLevels.includes(req.body?.classificationLevel)
    ? req.body.classificationLevel
    : 'TOP SECRET';

  const folder = await PrivateFolder.create({
    title,
    description: sanitizeString(req.body?.description, 600),
    classificationLevel,
    createdBy: req.user._id,
  });

  await logActivity({
    req,
    actor: req.user,
    action: 'VAULT_FOLDER_CREATED',
    resourceType: 'PrivateFolder',
    resourceId: folder._id,
    summary: `Created classified vault folder "${title}".`,
  });
  return sendSuccess(res, folder, 'Classified folder created.', 201);
}

export async function updatePrivateFolder(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  const folder = await PrivateFolder.findById(req.params.id);
  if (!folder) return sendError(res, 'Classified folder not found.', 404, 'NOT_FOUND');

  if (req.body?.title !== undefined) folder.title = sanitizeString(req.body.title, 100) || folder.title;
  if (req.body?.description !== undefined) folder.description = sanitizeString(req.body.description, 600);
  if (['CONFIDENTIAL', 'TOP SECRET', 'EYES ONLY'].includes(req.body?.classificationLevel)) {
    folder.classificationLevel = req.body.classificationLevel;
  }
  await folder.save();
  return sendSuccess(res, folder, 'Classified folder updated.');
}

export async function deletePrivateFolder(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  const folder = await PrivateFolder.findById(req.params.id);
  if (!folder) return sendError(res, 'Classified folder not found.', 404, 'NOT_FOUND');

  const items = await Media.find({ scope: 'vault', folderId: folder._id });
  for (const item of items) {
    await deleteFromCloudinary(item);
  }
  await Media.deleteMany({ scope: 'vault', folderId: folder._id });
  await PrivateFolder.findByIdAndDelete(folder._id);

  await logActivity({
    req,
    actor: req.user,
    action: 'VAULT_FOLDER_DELETED',
    resourceType: 'PrivateFolder',
    resourceId: folder._id,
    summary: `Shredded classified folder "${folder.title}" and ${items.length} file(s).`,
  });
  return sendSuccess(res, null, 'Classified folder shredded.');
}

export async function uploadPrivateMedia(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  const folder = await PrivateFolder.findById(req.params.id);
  if (!folder) return sendError(res, 'Classified folder not found.', 404, 'NOT_FOUND');

  const files = Array.isArray(req.files) ? req.files : [];
  if (!files.length) return sendError(res, 'No files provided.', 400, 'NO_FILE');

  const caption = sanitizeString(req.body?.caption, 300);
  const created = [];
  for (const file of files) {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) continue;
    const uploaded = await uploadBufferToCloudinary(file, { scope: 'vault', isPrivate: true });
    const media = await Media.create({
      scope: 'vault',
      visibility: 'admins',
      isPrivateAsset: true,
      folderId: folder._id,
      mimeType: file.mimetype,
      originalName: file.originalname,
      ...uploaded,
      caption,
      allowDownload: false,
      uploadedBy: req.user._id,
    });
    created.push(serializeMediaForClient(media, { includeSignedUrl: true }));
  }

  if (created.length && !folder.coverMedia) {
    const firstImg = created.find((m) => m.resourceType === 'image') || created[0];
    folder.coverMedia = firstImg._id;
    await folder.save();
  }

  await logActivity({
    req,
    actor: req.user,
    action: 'VAULT_MEDIA_UPLOADED',
    resourceType: 'PrivateFolder',
    resourceId: folder._id,
    summary: `Uploaded ${created.length} classified file(s) to "${folder.title}".`,
  });
  return sendSuccess(res, created, 'Evidence locked in vault.', 201);
}

export async function updatePrivateMedia(req, res) {
  if (!isValidObjectId(req.params.mediaId)) return sendError(res, 'Invalid media ID.', 400, 'INVALID_ID');
  const media = await Media.findOne({ _id: req.params.mediaId, scope: 'vault' });
  if (!media) return sendError(res, 'Classified media not found.', 404, 'NOT_FOUND');

  if (req.body?.caption !== undefined) media.caption = sanitizeString(req.body.caption, 300);
  await media.save();
  return sendSuccess(res, serializeMediaForClient(media, { includeSignedUrl: true }), 'Caption updated.');
}

export async function deletePrivateMedia(req, res) {
  if (!isValidObjectId(req.params.mediaId)) return sendError(res, 'Invalid media ID.', 400, 'INVALID_ID');
  const media = await Media.findOne({ _id: req.params.mediaId, scope: 'vault' });
  if (!media) return sendError(res, 'Classified media not found.', 404, 'NOT_FOUND');

  await deleteFromCloudinary(media);
  await Media.findByIdAndDelete(media._id);

  await logActivity({
    req,
    actor: req.user,
    action: 'VAULT_MEDIA_DELETED',
    resourceType: 'Media',
    resourceId: media._id,
    summary: `Deleted classified file from vault.`,
  });
  return sendSuccess(res, null, 'Classified evidence deleted.');
}
