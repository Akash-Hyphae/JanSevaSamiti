import { GalleryFolder } from '../models/GalleryFolder.js';
import { Media } from '../models/Media.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { escapeRegex, isValidObjectId, sanitizeString } from '../utils/validators.js';
import { deleteFromCloudinary, uploadBufferToCloudinary } from '../services/cloudinaryService.js';
import { logActivity } from '../services/activityLogService.js';
import { createNotifications } from '../services/notificationService.js';

export async function listFolders(_req, res) {
  const folders = await GalleryFolder.find({})
    .populate('coverMedia')
    .sort({ order: 1, createdAt: -1 })
    .lean();

  const counts = await Media.aggregate([
    { $match: { scope: 'gallery', visibility: 'members' } },
    { $group: { _id: '$folderId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  const data = folders.map((f) => ({
    ...f,
    mediaCount: countMap.get(String(f._id)) || 0,
    thumbnailUrl: f.coverUrl || f.coverMedia?.thumbnailUrl || f.coverMedia?.url || '',
  }));
  return sendSuccess(res, data);
}

export async function getFolderDetail(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  }
  const folder = await GalleryFolder.findById(req.params.id).populate('coverMedia').lean();
  if (!folder) {
    return sendError(res, 'Folder not found.', 404, 'NOT_FOUND');
  }

  const filter = { scope: 'gallery', folderId: folder._id, visibility: 'members' };
  const search = sanitizeString(req.query.search, 120);
  if (search) {
    filter.caption = { $regex: escapeRegex(search), $options: 'i' };
  }
  const sort =
    req.query.sort === 'oldest'
      ? { createdAt: 1 }
      : req.query.sort === 'order'
      ? { order: 1, createdAt: -1 }
      : { createdAt: -1 };

  const media = await Media.find(filter)
    .populate('uploadedBy', 'fullName nickname accentColor')
    .sort(sort)
    .lean();

  return sendSuccess(res, { folder, media });
}

export async function createFolder(req, res) {
  const title = sanitizeString(req.body?.title, 80);
  if (!title) return sendError(res, 'Folder title is required.', 400, 'VALIDATION_ERROR');

  let coverUrl = '';
  if (req.file && req.file.mimetype.startsWith('image/')) {
    const uploaded = await uploadBufferToCloudinary(req.file, { scope: 'gallery', isPrivate: false });
    coverUrl = uploaded.thumbnailUrl || uploaded.url;
  }

  const folder = await GalleryFolder.create({
    title,
    description: sanitizeString(req.body?.description, 500),
    coverUrl,
    allowDownloads: req.body?.allowDownloads !== 'false' && req.body?.allowDownloads !== false,
    createdBy: req.user._id,
  });

  await logActivity({
    req,
    actor: req.user,
    action: 'GALLERY_FOLDER_CREATED',
    resourceType: 'GalleryFolder',
    resourceId: folder._id,
    summary: `Created gallery folder "${title}"`,
  });
  return sendSuccess(res, folder, 'Gallery folder created.', 201);
}

export async function updateFolder(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  }
  const folder = await GalleryFolder.findById(req.params.id);
  if (!folder) return sendError(res, 'Folder not found.', 404, 'NOT_FOUND');

  if (req.body?.title !== undefined) {
    const title = sanitizeString(req.body.title, 80);
    if (!title) return sendError(res, 'Title cannot be empty.', 400, 'VALIDATION_ERROR');
    folder.title = title;
  }
  if (req.body?.description !== undefined) folder.description = sanitizeString(req.body.description, 500);
  if (req.body?.allowDownloads !== undefined) {
    folder.allowDownloads = req.body.allowDownloads === true || req.body.allowDownloads === 'true';
  }
  if (req.body?.coverMedia && isValidObjectId(req.body.coverMedia)) {
    const m = await Media.findOne({ _id: req.body.coverMedia, scope: 'gallery', folderId: folder._id });
    if (m) {
      folder.coverMedia = m._id;
      folder.coverUrl = m.thumbnailUrl || m.url;
    }
  }
  if (req.file && req.file.mimetype.startsWith('image/')) {
    const uploaded = await uploadBufferToCloudinary(req.file, { scope: 'gallery', isPrivate: false });
    folder.coverUrl = uploaded.thumbnailUrl || uploaded.url;
  }
  await folder.save();

  await logActivity({
    req,
    actor: req.user,
    action: 'GALLERY_FOLDER_UPDATED',
    resourceType: 'GalleryFolder',
    resourceId: folder._id,
    summary: `Updated gallery folder "${folder.title}"`,
  });
  return sendSuccess(res, folder, 'Folder updated.');
}

export async function deleteFolder(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  }
  const folder = await GalleryFolder.findById(req.params.id);
  if (!folder) return sendError(res, 'Folder not found.', 404, 'NOT_FOUND');

  const items = await Media.find({ scope: 'gallery', folderId: folder._id });
  for (const item of items) {
    await deleteFromCloudinary(item);
  }
  await Media.deleteMany({ scope: 'gallery', folderId: folder._id });
  await GalleryFolder.findByIdAndDelete(folder._id);

  await logActivity({
    req,
    actor: req.user,
    action: 'GALLERY_FOLDER_DELETED',
    resourceType: 'GalleryFolder',
    resourceId: folder._id,
    summary: `Deleted gallery folder "${folder.title}" and ${items.length} media files.`,
  });
  return sendSuccess(res, null, 'Folder and its media deleted.');
}

export async function uploadFolderMedia(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid folder ID.', 400, 'INVALID_ID');
  }
  const folder = await GalleryFolder.findById(req.params.id);
  if (!folder) return sendError(res, 'Folder not found.', 404, 'NOT_FOUND');

  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length === 0) {
    return sendError(res, 'Please select at least one file to upload.', 400, 'NO_FILE');
  }

  const caption = sanitizeString(req.body?.caption, 300);
  const created = [];
  for (const file of files) {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) {
      continue;
    }
    const uploaded = await uploadBufferToCloudinary(file, { scope: 'gallery', isPrivate: false });
    const media = await Media.create({
      scope: 'gallery',
      visibility: 'members',
      isPrivateAsset: false,
      folderId: folder._id,
      mimeType: file.mimetype,
      originalName: file.originalname,
      ...uploaded,
      caption,
      allowDownload: folder.allowDownloads,
      uploadedBy: req.user._id,
    });
    created.push(media);
  }

  if (created.length > 0 && !folder.coverMedia && !folder.coverUrl) {
    const firstImage = created.find((m) => m.resourceType === 'image') || created[0];
    folder.coverMedia = firstImage._id;
    folder.coverUrl = firstImage.thumbnailUrl || firstImage.url;
    await folder.save();
  }

  await logActivity({
    req,
    actor: req.user,
    action: 'GALLERY_MEDIA_UPLOADED',
    resourceType: 'GalleryFolder',
    resourceId: folder._id,
    summary: `Uploaded ${created.length} file(s) to "${folder.title}".`,
  });

  if (created.length > 0) {
    await createNotifications({
      excludeUserId: req.user._id,
      actor: req.user,
      type: 'gallery',
      title: `New memories in ${folder.title}`,
      body: `${req.user.nickname} uploaded ${created.length} new file(s).`,
      link: `/gallery/${folder._id}`,
      visibility: 'members',
    });
  }

  return sendSuccess(res, created, 'Kaand Successfully Uploaded.', 201);
}

export async function updateGalleryMedia(req, res) {
  if (!isValidObjectId(req.params.mediaId)) {
    return sendError(res, 'Invalid media ID.', 400, 'INVALID_ID');
  }
  const media = await Media.findOne({ _id: req.params.mediaId, scope: 'gallery' });
  if (!media) return sendError(res, 'Media not found.', 404, 'NOT_FOUND');

  if (req.body?.caption !== undefined) media.caption = sanitizeString(req.body.caption, 300);
  if (req.body?.allowDownload !== undefined) media.allowDownload = Boolean(req.body.allowDownload);
  if (req.body?.targetFolderId && isValidObjectId(req.body.targetFolderId)) {
    const target = await GalleryFolder.findById(req.body.targetFolderId);
    if (!target) return sendError(res, 'Destination folder not found.', 404, 'NOT_FOUND');
    media.folderId = target._id;
  }
  await media.save();
  return sendSuccess(res, media, 'Media updated.');
}

export async function reorderGalleryMedia(req, res) {
  const orderedIds = req.body?.orderedIds;
  if (!Array.isArray(orderedIds)) {
    return sendError(res, 'orderedIds array is required.', 400, 'VALIDATION_ERROR');
  }
  const ops = orderedIds
    .filter((id) => isValidObjectId(id))
    .map((id, idx) => ({
      updateOne: { filter: { _id: id, scope: 'gallery' }, update: { $set: { order: idx } } },
    }));
  if (ops.length) await Media.bulkWrite(ops);
  return sendSuccess(res, null, 'Media reordered.');
}

export async function deleteGalleryMedia(req, res) {
  if (!isValidObjectId(req.params.mediaId)) {
    return sendError(res, 'Invalid media ID.', 400, 'INVALID_ID');
  }
  const media = await Media.findOne({ _id: req.params.mediaId, scope: 'gallery' });
  if (!media) return sendError(res, 'Media not found.', 404, 'NOT_FOUND');

  await deleteFromCloudinary(media);
  await Media.findByIdAndDelete(media._id);

  await logActivity({
    req,
    actor: req.user,
    action: 'GALLERY_MEDIA_DELETED',
    resourceType: 'Media',
    resourceId: media._id,
    summary: `Deleted media "${media.originalName || media._id}" from gallery.`,
  });
  return sendSuccess(res, null, 'Media deleted.');
}
