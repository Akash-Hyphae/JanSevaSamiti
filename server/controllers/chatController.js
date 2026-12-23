import { Message } from '../models/Message.js';
import { Media } from '../models/Media.js';
import { Reaction } from '../models/Reaction.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isAdminOrAbove, canModifyOwnedResource } from '../utils/permissions.js';
import { escapeRegex, isValidObjectId, sanitizeSafeUrl, sanitizeString } from '../utils/validators.js';
import { deleteFromCloudinary, uploadBufferToCloudinary } from '../services/cloudinaryService.js';
import { createNotifications, getIO } from '../services/notificationService.js';
import { logActivity } from '../services/activityLogService.js';

async function attachReactionsToMessages(messages) {
  if (!messages.length) return [];
  const ids = messages.map((m) => m._id);
  const reactions = await Reaction.find({ targetType: 'message', targetId: { $in: ids } })
    .populate('user', 'fullName nickname accentColor')
    .lean();

  const map = new Map();
  for (const r of reactions) {
    const key = String(r.targetId);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return messages.map((m) => ({
    ...m,
    reactions: map.get(String(m._id)) || [],
  }));
}

export async function listMessages(req, res) {
  const limit = Math.min(80, Math.max(1, parseInt(req.query.limit, 10) || 40));
  const filter = {};
  if (req.query.before && isValidObjectId(req.query.before)) {
    const cursor = await Message.findById(req.query.before).select('createdAt').lean();
    if (cursor) filter.createdAt = { $lt: cursor.createdAt };
  }
  const search = sanitizeString(req.query.search, 120);
  if (search) {
    filter.text = { $regex: escapeRegex(search), $options: 'i' };
    filter.deleted = false;
  }

  const messages = await Message.find(filter)
    .populate('sender', 'fullName nickname avatarUrl accentColor role customStatus')
    .populate('attachments')
    .populate('mentions', 'fullName nickname')
    .populate({
      path: 'replyTo',
      select: 'text sender deleted',
      populate: { path: 'sender', select: 'fullName nickname' },
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const ordered = messages.reverse();
  const withReactions = await attachReactionsToMessages(ordered);
  return sendSuccess(res, {
    messages: withReactions,
    hasMore: messages.length === limit,
  });
}

export async function listPinnedMessages(_req, res) {
  const pinned = await Message.find({ pinned: true, deleted: false })
    .populate('sender', 'fullName nickname avatarUrl accentColor')
    .populate('attachments')
    .sort({ pinnedAt: -1 })
    .limit(25)
    .lean();
  return sendSuccess(res, pinned);
}

export async function sendMessage(req, res) {
  const settings = await WebsiteSettings.findOne({ key: 'global' }).lean();
  if (settings && settings.chatEnabled === false && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Group chat is temporarily paused by admins.', 403, 'CHAT_DISABLED');
  }

  const text = sanitizeString(req.body?.text, 4000);
  const gifUrl = sanitizeSafeUrl(req.body?.gifUrl);
  const files = Array.isArray(req.files) ? req.files : [];
  if (!text && !gifUrl && files.length === 0) {
    return sendError(res, 'Message cannot be empty.', 400, 'VALIDATION_ERROR');
  }

  const attachmentIds = [];
  for (const file of files) {
    const uploaded = await uploadBufferToCloudinary(file, { scope: 'chat', isPrivate: false });
    const media = await Media.create({
      scope: 'chat',
      visibility: 'members',
      isPrivateAsset: false,
      mimeType: file.mimetype,
      originalName: file.originalname,
      ...uploaded,
      uploadedBy: req.user._id,
    });
    attachmentIds.push(media._id);
  }

  let replyTo = null;
  if (req.body?.replyTo && isValidObjectId(req.body.replyTo)) {
    replyTo = req.body.replyTo;
  }

  let mentions = [];
  if (req.body?.mentions) {
    const raw = Array.isArray(req.body.mentions) ? req.body.mentions : String(req.body.mentions).split(',');
    mentions = raw.filter((id) => isValidObjectId(id));
  }

  const msg = await Message.create({
    sender: req.user._id,
    text,
    gifUrl,
    replyTo,
    mentions,
    attachments: attachmentIds,
    readBy: [req.user._id],
    clientTempId: sanitizeString(req.body?.clientTempId, 80),
  });

  await msg.populate([
    { path: 'sender', select: 'fullName nickname avatarUrl accentColor role customStatus' },
    { path: 'attachments' },
    { path: 'mentions', select: 'fullName nickname' },
    {
      path: 'replyTo',
      select: 'text sender deleted',
      populate: { path: 'sender', select: 'fullName nickname' },
    },
  ]);

  const payload = { ...msg.toObject(), reactions: [] };
  const io = getIO();
  if (io) io.to('group:members').emit('chat:message:new', payload);

  if (mentions.length > 0) {
    await createNotifications({
      recipientIds: mentions,
      excludeUserId: req.user._id,
      actor: req.user,
      type: 'mention',
      title: `${req.user.nickname} mentioned you in The Adda`,
      body: text.slice(0, 140) || 'Sent an attachment.',
      link: '/chat',
      visibility: 'members',
    });
  }

  return sendSuccess(res, payload, 'Message Delivered, Reply Ki Guarantee Nahi.', 201);
}

export async function editMessage(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid message ID.', 400, 'INVALID_ID');
  const msg = await Message.findById(req.params.id);
  if (!msg || msg.deleted) return sendError(res, 'Message not found.', 404, 'NOT_FOUND');
  if (String(msg.sender) !== String(req.user._id)) {
    return sendError(res, 'You can only edit your own messages.', 403, 'FORBIDDEN');
  }
  const text = sanitizeString(req.body?.text, 4000);
  if (!text) return sendError(res, 'Message text cannot be empty.', 400, 'VALIDATION_ERROR');
  msg.text = text;
  msg.editedAt = new Date();
  await msg.save();

  const io = getIO();
  if (io) {
    io.to('group:members').emit('chat:message:updated', {
      _id: msg._id,
      text: msg.text,
      editedAt: msg.editedAt,
    });
  }
  return sendSuccess(res, msg, 'Message updated.');
}

export async function deleteMessage(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid message ID.', 400, 'INVALID_ID');
  const msg = await Message.findById(req.params.id).populate('attachments');
  if (!msg) return sendError(res, 'Message not found.', 404, 'NOT_FOUND');
  if (!canModifyOwnedResource(req.user, msg.sender, { allowAdmin: true })) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }

  for (const att of msg.attachments || []) {
    await deleteFromCloudinary(att);
    await Media.findByIdAndDelete(att._id);
  }
  msg.text = '';
  msg.gifUrl = '';
  msg.attachments = [];
  msg.deleted = true;
  msg.deletedBy = req.user._id;
  msg.pinned = false;
  await msg.save();

  const io = getIO();
  if (io) io.to('group:members').emit('chat:message:deleted', { _id: msg._id });

  if (isAdminOrAbove(req.user) && String(msg.sender) !== String(req.user._id)) {
    await logActivity({
      req,
      actor: req.user,
      action: 'CHAT_MESSAGE_MODERATED',
      resourceType: 'Message',
      resourceId: msg._id,
      summary: `${req.user.nickname} removed a chat message.`,
    });
  }
  return sendSuccess(res, null, 'Message deleted.');
}

export async function togglePinMessage(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid message ID.', 400, 'INVALID_ID');
  const msg = await Message.findById(req.params.id).populate('sender', 'fullName nickname');
  if (!msg || msg.deleted) return sendError(res, 'Message not found.', 404, 'NOT_FOUND');

  msg.pinned = !msg.pinned;
  msg.pinnedBy = msg.pinned ? req.user._id : null;
  msg.pinnedAt = msg.pinned ? new Date() : null;
  await msg.save();

  const io = getIO();
  if (io) io.to('group:members').emit('chat:message:pinned', { _id: msg._id, pinned: msg.pinned, pinnedAt: msg.pinnedAt });

  if (msg.pinned) {
    await createNotifications({
      excludeUserId: req.user._id,
      actor: req.user,
      type: 'pinned_message',
      title: 'Message pinned in The Adda',
      body: msg.text.slice(0, 120) || 'Attachment pinned.',
      link: '/chat',
      visibility: 'members',
    });
  }
  return sendSuccess(res, msg, msg.pinned ? 'Message pinned.' : 'Message unpinned.');
}
