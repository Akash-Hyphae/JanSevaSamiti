import { Reaction } from '../models/Reaction.js';
import { Post } from '../models/Post.js';
import { Message } from '../models/Message.js';
import { Comment } from '../models/Comment.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { createNotifications, emitByVisibility } from '../services/notificationService.js';

export async function toggleReaction(req, res) {
  const { targetType, targetId } = req.body || {};
  const emoji = sanitizeString(req.body?.emoji, 16);
  if (!['post', 'comment', 'message'].includes(targetType) || !isValidObjectId(targetId) || !emoji) {
    return sendError(res, 'targetType, targetId, and emoji are required.', 400, 'VALIDATION_ERROR');
  }

  let visibility = 'members';
  let ownerId = null;

  if (targetType === 'post') {
    const post = await Post.findById(targetId).select('visibility author').lean();
    if (!post) return sendError(res, 'Post not found.', 404, 'NOT_FOUND');
    visibility = post.visibility;
    ownerId = post.author;
  } else if (targetType === 'comment') {
    const comment = await Comment.findById(targetId).select('visibility author').lean();
    if (!comment) return sendError(res, 'Comment not found.', 404, 'NOT_FOUND');
    visibility = comment.visibility;
    ownerId = comment.author;
  } else if (targetType === 'message') {
    const msg = await Message.findById(targetId).select('sender deleted').lean();
    if (!msg || msg.deleted) return sendError(res, 'Message not found.', 404, 'NOT_FOUND');
    ownerId = msg.sender;
  }

  if (visibility === 'admins' && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }

  const existing = await Reaction.findOne({ targetType, targetId, user: req.user._id, emoji });
  let action = 'added';
  if (existing) {
    await Reaction.findByIdAndDelete(existing._id);
    action = 'removed';
  } else {
    await Reaction.create({ targetType, targetId, user: req.user._id, emoji });
    if (ownerId && String(ownerId) !== String(req.user._id)) {
      await createNotifications({
        recipientIds: [ownerId],
        excludeUserId: req.user._id,
        actor: req.user,
        type: 'reaction',
        title: `${req.user.nickname} reacted ${emoji}`,
        body: `On your ${targetType}.`,
        link: targetType === 'message' ? '/chat' : '/wall',
        visibility,
      });
    }
  }

  const reactions = await Reaction.find({ targetType, targetId })
    .populate('user', 'fullName nickname accentColor')
    .lean();

  emitByVisibility(visibility, 'reaction:updated', { targetType, targetId, reactions });
  return sendSuccess(res, { action, reactions });
}
