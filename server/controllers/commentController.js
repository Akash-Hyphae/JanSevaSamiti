import { Comment } from '../models/Comment.js';
import { Post } from '../models/Post.js';
import { canModifyOwnedResource, isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { createNotifications, emitByVisibility } from '../services/notificationService.js';

export async function addComment(req, res) {
  const postId = req.params.postId || req.body?.postId;
  if (!isValidObjectId(postId)) return sendError(res, 'Invalid post ID.', 400, 'INVALID_ID');
  const post = await Post.findById(postId);
  if (!post) return sendError(res, 'Post not found.', 404, 'NOT_FOUND');
  if (post.visibility === 'admins' && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }

  const content = sanitizeString(req.body?.content, 1500);
  if (!content) return sendError(res, 'Comment cannot be empty.', 400, 'VALIDATION_ERROR');

  const parentComment = req.body?.parentComment && isValidObjectId(req.body.parentComment) ? req.body.parentComment : null;
  const comment = await Comment.create({
    post: post._id,
    author: req.user._id,
    parentComment,
    content,
    visibility: post.visibility,
  });
  await comment.populate('author', 'fullName nickname avatarUrl accentColor role');
  emitByVisibility(post.visibility, 'wall:comment:new', { postId: post._id, comment });

  if (String(post.author) !== String(req.user._id)) {
    await createNotifications({
      recipientIds: [post.author],
      excludeUserId: req.user._id,
      actor: req.user,
      type: 'reply',
      title: `${req.user.nickname} commented on your post`,
      body: content.slice(0, 120),
      link: post.visibility === 'admins' ? '/wall?tab=private' : '/wall',
      visibility: post.visibility,
    });
  }
  return sendSuccess(res, comment, 'Comment posted.', 201);
}

export async function deleteComment(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid comment ID.', 400, 'INVALID_ID');
  const comment = await Comment.findById(req.params.id);
  if (!comment) return sendError(res, 'Comment not found.', 404, 'NOT_FOUND');
  if (!canModifyOwnedResource(req.user, comment.author, { allowAdmin: true })) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }
  await Comment.findByIdAndDelete(comment._id);
  emitByVisibility(comment.visibility, 'wall:comment:deleted', { postId: comment.post, commentId: comment._id });
  return sendSuccess(res, null, 'Comment deleted.');
}
