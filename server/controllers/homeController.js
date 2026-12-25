import { HomeMemory } from '../models/HomeMemory.js';
import { Media } from '../models/Media.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import { deleteFromCloudinary, serializeMediaForClient, uploadBufferToCloudinary } from '../services/cloudinaryService.js';
import { logActivity } from '../services/activityLogService.js';

export async function listPublishedMemories(req, res) {
  const filter = { published: true };
  if (!isAdminOrAbove(req.user)) {
    filter.visibility = 'members';
  }
  const memories = await HomeMemory.find(filter)
    .populate('media')
    .sort({ order: 1, createdAt: -1 })
    .lean();

  const serialized = memories
    .filter((m) => m.media)
    .map((m) => ({
      ...m,
      media: serializeMediaForClient(m.media, { includeSignedUrl: m.media.isPrivateAsset && isAdminOrAbove(req.user) }),
    }));
  return sendSuccess(res, serialized);
}

export async function listAllMemoriesAdmin(_req, res) {
  const memories = await HomeMemory.find({})
    .populate('media')
    .populate('createdBy', 'fullName nickname')
    .sort({ order: 1, createdAt: -1 })
    .lean();

  const serialized = memories.map((m) => ({
    ...m,
    media: m.media ? serializeMediaForClient(m.media, { includeSignedUrl: m.media.isPrivateAsset }) : null,
  }));
  return sendSuccess(res, serialized);
}

export async function createHomeMemory(req, res) {
  if (!req.file) {
    return sendError(res, 'Photograph is required.', 400, 'NO_FILE');
  }
  if (!req.file.mimetype.startsWith('image/')) {
    return sendError(res, 'Homepage memories must be image files.', 400, 'INVALID_FILE_TYPE');
  }
  const caption = sanitizeString(req.body?.caption, 220);
  if (!caption) {
    return sendError(res, 'Caption is required.', 400, 'VALIDATION_ERROR');
  }

  const uploaded = await uploadBufferToCloudinary(req.file, { scope: 'home', isPrivate: false });
  let media = null;
  let memory = null;
  try {
    media = await Media.create({
      scope: 'home',
      visibility: req.body?.visibility === 'admins' ? 'admins' : 'members',
      isPrivateAsset: false,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      ...uploaded,
      caption,
      uploadedBy: req.user._id,
    });

    const maxOrderDoc = await HomeMemory.findOne().sort({ order: -1 }).select('order').lean();
    const nextOrder = (maxOrderDoc?.order ?? -1) + 1;
    const rotationRaw = Number(req.body?.rotation);
    const rotation = Number.isFinite(rotationRaw)
      ? Math.max(-18, Math.min(18, rotationRaw))
      : Math.round((Math.random() * 10 - 5) * 10) / 10;

    memory = await HomeMemory.create({
      media: media._id,
      caption,
      note: sanitizeString(req.body?.note, 120),
      sticker: sanitizeString(req.body?.sticker, 40),
      tapeColor: sanitizeString(req.body?.tapeColor, 20) || '#CCFF00',
      rotation,
      order: nextOrder,
      published: req.body?.published !== 'false' && req.body?.published !== false,
      visibility: req.body?.visibility === 'admins' ? 'admins' : 'members',
      createdBy: req.user._id,
    });

    await memory.populate('media');
  } catch (err) {
    if (media?._id && !memory?._id) {
      await Media.findByIdAndDelete(media._id).catch(() => {});
    }
    if (!memory?._id) {
      await deleteFromCloudinary(uploaded);
    }
    throw err;
  }

  await logActivity({
    req,
    actor: req.user,
    action: 'HOME_MEMORY_CREATED',
    resourceType: 'HomeMemory',
    resourceId: memory._id,
    summary: `Added homepage memory: "${caption}"`,
  });
  return sendSuccess(res, memory, 'Memory saved forever.', 201);
}

export async function updateHomeMemory(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid memory ID.', 400, 'INVALID_ID');
  }
  const memory = await HomeMemory.findById(req.params.id).populate('media');
  if (!memory) {
    return sendError(res, 'Memory not found.', 404, 'NOT_FOUND');
  }

  const oldMedia = memory.media;
  let uploadedReplacement = null;
  let newMedia = null;
  let saved = false;

  if (req.file) {
    if (!req.file.mimetype.startsWith('image/')) {
      return sendError(res, 'Homepage memories must be image files.', 400, 'INVALID_FILE_TYPE');
    }
    uploadedReplacement = await uploadBufferToCloudinary(req.file, { scope: 'home', isPrivate: false });
  }

  try {
    if (uploadedReplacement) {
      newMedia = await Media.create({
        scope: 'home',
        visibility: req.body?.visibility === 'admins' || req.body?.visibility === 'members'
          ? req.body.visibility
          : memory.visibility,
        isPrivateAsset: false,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        ...uploadedReplacement,
        caption: sanitizeString(req.body?.caption, 220) || memory.caption,
        uploadedBy: req.user._id,
      });
      memory.media = newMedia._id;
    }

    if (req.body?.caption !== undefined) memory.caption = sanitizeString(req.body.caption, 220) || memory.caption;
    if (req.body?.note !== undefined) memory.note = sanitizeString(req.body.note, 120);
    if (req.body?.sticker !== undefined) memory.sticker = sanitizeString(req.body.sticker, 40);
    if (req.body?.tapeColor !== undefined) memory.tapeColor = sanitizeString(req.body.tapeColor, 20);
    if (req.body?.rotation !== undefined && Number.isFinite(Number(req.body.rotation))) {
      memory.rotation = Math.max(-18, Math.min(18, Number(req.body.rotation)));
    }
    if (req.body?.published !== undefined) {
      memory.published = req.body.published === true || req.body.published === 'true';
    }
    if (req.body?.visibility === 'admins' || req.body?.visibility === 'members') {
      memory.visibility = req.body.visibility;
    }
    memory.updatedBy = req.user._id;
    await memory.save();
    saved = true;
    await memory.populate('media');
  } catch (err) {
    if (!saved) {
      if (newMedia?._id) {
        await Media.findByIdAndDelete(newMedia._id).catch(() => {});
      }
      if (uploadedReplacement) {
        await deleteFromCloudinary(uploadedReplacement);
      }
    }
    throw err;
  }

  // Only delete the old image AFTER the new Media doc and updated HomeMemory are committed
  if (newMedia && oldMedia) {
    try {
      await deleteFromCloudinary(oldMedia);
      await Media.findByIdAndDelete(oldMedia._id);
    } catch (cleanupErr) {
      console.warn('[HomeMemory] Old media cleanup warning:', cleanupErr.message);
    }
  }

  await logActivity({
    req,
    actor: req.user,
    action: 'HOME_MEMORY_UPDATED',
    resourceType: 'HomeMemory',
    resourceId: memory._id,
    summary: `Updated homepage memory: "${memory.caption}"`,
  });
  return sendSuccess(res, memory, 'Homepage memory updated.');
}

export async function reorderHomeMemories(req, res) {
  const orderedIds = req.body?.orderedIds;
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return sendError(res, 'orderedIds array is required.', 400, 'VALIDATION_ERROR');
  }
  const ops = orderedIds
    .filter((id) => isValidObjectId(id))
    .map((id, idx) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { order: idx, updatedBy: req.user._id } },
      },
    }));
  if (ops.length > 0) {
    await HomeMemory.bulkWrite(ops);
  }
  await logActivity({
    req,
    actor: req.user,
    action: 'HOME_MEMORY_REORDERED',
    resourceType: 'HomeMemory',
    summary: `Reordered ${ops.length} homepage memories.`,
  });
  return sendSuccess(res, null, 'Memory wall order saved.');
}

export async function deleteHomeMemory(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid memory ID.', 400, 'INVALID_ID');
  }
  const memory = await HomeMemory.findById(req.params.id).populate('media');
  if (!memory) {
    return sendError(res, 'Memory not found.', 404, 'NOT_FOUND');
  }
  if (memory.media) {
    await deleteFromCloudinary(memory.media);
    await Media.findByIdAndDelete(memory.media._id);
  }
  await HomeMemory.findByIdAndDelete(memory._id);
  await logActivity({
    req,
    actor: req.user,
    action: 'HOME_MEMORY_DELETED',
    resourceType: 'HomeMemory',
    resourceId: memory._id,
    summary: `Deleted homepage memory: "${memory.caption}"`,
  });
  return sendSuccess(res, null, 'Memory deleted.');
}
