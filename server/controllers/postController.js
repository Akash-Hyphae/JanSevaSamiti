import { Post } from '../models/Post.js';
import { Comment } from '../models/Comment.js';
import { Reaction } from '../models/Reaction.js';
import { Poll } from '../models/Poll.js';
import { Vote } from '../models/Vote.js';
import { Event } from '../models/Event.js';
import { RSVP } from '../models/RSVP.js';
import { Media } from '../models/Media.js';
import { User } from '../models/User.js';
import { WebsiteSettings } from '../models/WebsiteSettings.js';
import { canModifyOwnedResource, isAdminOrAbove } from '../utils/permissions.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { escapeRegex, isValidObjectId, sanitizeString } from '../utils/validators.js';
import { computePollResults, computeRsvpSummary } from '../utils/pollLogic.js';
import { sendError, sendSuccess } from '../utils/response.js';
import {
  deleteFromCloudinary,
  serializeMediaForClient,
  uploadBufferToCloudinary,
} from '../services/cloudinaryService.js';
import { createNotifications, emitByVisibility } from '../services/notificationService.js';
import { logActivity } from '../services/activityLogService.js';

const POST_TYPES = new Set([
  'general',
  'announcement',
  'event',
  'trip',
  'news',
  'meme',
  'photo',
  'video',
  'poll',
  'thought',
]);

async function hydratePosts(posts, currentUser) {
  if (!posts.length) return [];
  const postIds = posts.map((p) => p._id);
  const pollIds = posts.map((p) => p.linkedPoll?._id || p.linkedPoll).filter(Boolean);
  const eventIds = posts.map((p) => p.linkedEvent?._id || p.linkedEvent).filter(Boolean);

  const [reactions, comments, votes, rsvps, allMembers] = await Promise.all([
    Reaction.find({ targetType: 'post', targetId: { $in: postIds } })
      .populate('user', 'fullName nickname accentColor')
      .lean(),
    Comment.find({ post: { $in: postIds } })
      .populate('author', 'fullName nickname avatarUrl accentColor role')
      .sort({ createdAt: 1 })
      .lean(),
    pollIds.length
      ? Vote.find({ poll: { $in: pollIds } })
          .populate('user', 'fullName nickname avatarUrl accentColor')
          .lean()
      : [],
    eventIds.length
      ? RSVP.find({ event: { $in: eventIds } })
          .populate('user', 'fullName nickname avatarUrl accentColor')
          .lean()
      : [],
    eventIds.length
      ? User.find({ suspended: false }).select('fullName nickname avatarUrl accentColor').lean()
      : [],
  ]);

  const reactionsByPost = new Map();
  for (const r of reactions) {
    const k = String(r.targetId);
    if (!reactionsByPost.has(k)) reactionsByPost.set(k, []);
    reactionsByPost.get(k).push(r);
  }
  const commentsByPost = new Map();
  for (const c of comments) {
    const k = String(c.post);
    if (!commentsByPost.has(k)) commentsByPost.set(k, []);
    commentsByPost.get(k).push(c);
  }
  const votesByPoll = new Map();
  for (const v of votes) {
    const k = String(v.poll);
    if (!votesByPoll.has(k)) votesByPoll.set(k, []);
    votesByPoll.get(k).push(v);
  }
  const rsvpsByEvent = new Map();
  for (const r of rsvps) {
    const k = String(r.event);
    if (!rsvpsByEvent.has(k)) rsvpsByEvent.set(k, []);
    rsvpsByEvent.get(k).push(r);
  }

  return posts.map((post) => {
    const isAdmin = isAdminOrAbove(currentUser);
    const media = (post.media || []).map((m) =>
      serializeMediaForClient(m, { includeSignedUrl: m?.isPrivateAsset && isAdmin })
    );
    const linkedPoll = post.linkedPoll
      ? {
          ...post.linkedPoll,
          results: computePollResults(
            post.linkedPoll,
            votesByPoll.get(String(post.linkedPoll._id)) || [],
            currentUser._id
          ),
        }
      : null;
    const linkedEvent = post.linkedEvent
      ? {
          ...post.linkedEvent,
          rsvpSummary: computeRsvpSummary(
            rsvpsByEvent.get(String(post.linkedEvent._id)) || [],
            allMembers
          ),
          myRsvp:
            (rsvpsByEvent.get(String(post.linkedEvent._id)) || []).find(
              (r) => String(r.user?._id || r.user) === String(currentUser._id)
            )?.status || null,
        }
      : null;

    return {
      ...post,
      media,
      linkedPoll,
      linkedEvent,
      reactions: reactionsByPost.get(String(post._id)) || [],
      comments: commentsByPost.get(String(post._id)) || [],
    };
  });
}

export async function listPosts(req, res) {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 15, maxLimit: 50 });
  const isAdmin = isAdminOrAbove(req.user);

  const requestedVis = req.query.visibility;
  const filter = {};

  if (requestedVis === 'admins') {
    if (!isAdmin) return sendError(res, 'Forbidden: admin-only posts.', 403, 'ADMIN_ONLY');
    filter.visibility = 'admins';
  } else {
    filter.visibility = 'members';
  }

  if (!isAdmin) {
    filter.approved = true;
  } else if (req.query.pending === '1') {
    filter.approved = false;
  }

  if (req.query.type && POST_TYPES.has(req.query.type)) {
    filter.type = req.query.type;
  }

  const search = sanitizeString(req.query.search, 120);
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ title: rx }, { content: rx }];
  }

  const [posts, total] = await Promise.all([
    Post.find(filter)
      .populate('author', 'fullName nickname avatarUrl accentColor role')
      .populate('media')
      .populate('linkedPoll')
      .populate('linkedEvent')
      .sort({ pinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Post.countDocuments(filter),
  ]);

  const hydrated = await hydratePosts(posts, req.user);
  return sendSuccess(res, hydrated, 'OK', 200, buildPaginationMeta({ total, page, limit }));
}

export async function createPost(req, res) {
  const settings = await WebsiteSettings.findOne({ key: 'global' }).lean();
  const isAdmin = isAdminOrAbove(req.user);
  if (settings && settings.postingEnabled === false && !isAdmin) {
    return sendError(res, 'Posting is currently disabled by admins.', 403, 'POSTING_DISABLED');
  }

  const type = POST_TYPES.has(req.body?.type) ? req.body.type : 'general';
  let visibility = req.body?.visibility === 'admins' ? 'admins' : 'members';
  if (visibility === 'admins' && !isAdmin) {
    return sendError(res, 'Only administrators can create private posts.', 403, 'ADMIN_ONLY');
  }

  const title = sanitizeString(req.body?.title, 140);
  const content = sanitizeString(req.body?.content, 5000);
  const files = Array.isArray(req.files) ? req.files : [];

  const isPrivatePost = visibility === 'admins';
  const mediaIds = [];
  for (const file of files) {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) continue;
    const uploaded = await uploadBufferToCloudinary(file, {
      scope: isPrivatePost ? 'vault' : 'post',
      isPrivate: isPrivatePost,
    });
    const media = await Media.create({
      scope: isPrivatePost ? 'vault' : 'post',
      visibility,
      isPrivateAsset: isPrivatePost,
      mimeType: file.mimetype,
      originalName: file.originalname,
      ...uploaded,
      allowDownload: !isPrivatePost,
      uploadedBy: req.user._id,
    });
    mediaIds.push(media._id);
  }

  let linkedPollId = null;
  let linkedEventId = null;

  if (type === 'poll' && req.body?.pollData) {
    const rawPoll = typeof req.body.pollData === 'string' ? JSON.parse(req.body.pollData) : req.body.pollData;
    const question = sanitizeString(rawPoll?.question, 240);
    const options = Array.isArray(rawPoll?.options)
      ? rawPoll.options.map((o) => sanitizeString(o, 120)).filter(Boolean)
      : [];
    if (!question || options.length < 2) {
      return sendError(res, 'Poll requires a question and at least 2 options.', 400, 'VALIDATION_ERROR');
    }
    const poll = await Poll.create({
      question,
      options: options.slice(0, 12),
      allowMultiple: Boolean(rawPoll.allowMultiple),
      isAnonymous: Boolean(rawPoll.isAnonymous),
      deadline: rawPoll.deadline ? new Date(rawPoll.deadline) : null,
      visibility,
      createdBy: req.user._id,
    });
    linkedPollId = poll._id;
  }

  if (type === 'event' && req.body?.eventData) {
    const rawEvent = typeof req.body.eventData === 'string' ? JSON.parse(req.body.eventData) : req.body.eventData;
    const eventTitle = sanitizeString(rawEvent?.title, 140) || title;
    const location = sanitizeString(rawEvent?.location, 200);
    if (!eventTitle || !rawEvent?.date || !location) {
      return sendError(res, 'Event requires title, date, and location.', 400, 'VALIDATION_ERROR');
    }
    const event = await Event.create({
      title: eventTitle,
      category: ['meetup', 'birthday', 'dinner', 'trip', 'gaming', 'reunion', 'random'].includes(rawEvent.category)
        ? rawEvent.category
        : 'meetup',
      date: new Date(rawEvent.date),
      time: sanitizeString(rawEvent.time, 32),
      location,
      description: sanitizeString(rawEvent.description, 1500) || content,
      estimatedBudget: sanitizeString(rawEvent.estimatedBudget, 80),
      rsvpDeadline: rawEvent.rsvpDeadline ? new Date(rawEvent.rsvpDeadline) : null,
      organizer: req.user._id,
      visibility,
    });
    linkedEventId = event._id;
  }

  if (!title && !content && mediaIds.length === 0 && !linkedPollId && !linkedEventId) {
    return sendError(res, 'Post cannot be empty.', 400, 'VALIDATION_ERROR');
  }

  const approved = isAdmin || !(settings?.requirePostApproval);
  const post = await Post.create({
    author: req.user._id,
    type,
    visibility,
    title,
    content,
    media: mediaIds,
    linkedPoll: linkedPollId,
    linkedEvent: linkedEventId,
    approved,
  });

  if (linkedPollId) await Poll.findByIdAndUpdate(linkedPollId, { linkedPost: post._id });
  if (linkedEventId) await Event.findByIdAndUpdate(linkedEventId, { linkedPost: post._id });

  await post.populate([
    { path: 'author', select: 'fullName nickname avatarUrl accentColor role' },
    { path: 'media' },
    { path: 'linkedPoll' },
    { path: 'linkedEvent' },
  ]);

  const [hydrated] = await hydratePosts([post.toObject()], req.user);
  emitByVisibility(visibility, 'wall:post:new', hydrated);

  const notifType = type === 'announcement' ? 'announcement' : type === 'poll' ? 'poll' : type === 'event' ? 'event' : 'post';
  await createNotifications({
    excludeUserId: req.user._id,
    actor: req.user,
    type: notifType,
    title:
      type === 'announcement'
        ? `Announcement from ${req.user.nickname}`
        : type === 'event'
        ? `New Plan: ${title || hydrated.linkedEvent?.title}`
        : type === 'poll'
        ? `New Poll: ${hydrated.linkedPoll?.question}`
        : `${req.user.nickname} posted on The Wall`,
    body: content.slice(0, 140) || title,
    link: visibility === 'admins' ? '/wall?tab=private' : '/wall',
    visibility,
  });

  const toastMsg =
    type === 'event' ? 'Plan Ban Gaya, Ab Cancel Mat Karna.' : 'Kaand Successfully Uploaded.';
  return sendSuccess(res, hydrated, toastMsg, 201);
}

export async function updatePost(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid post ID.', 400, 'INVALID_ID');
  const post = await Post.findById(req.params.id);
  if (!post) return sendError(res, 'Post not found.', 404, 'NOT_FOUND');

  if (post.visibility === 'admins' && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }
  if (!canModifyOwnedResource(req.user, post.author, { allowAdmin: true })) {
    return sendError(res, 'You cannot edit this post.', 403, 'FORBIDDEN');
  }

  if (req.body?.title !== undefined) post.title = sanitizeString(req.body.title, 140);
  if (req.body?.content !== undefined) post.content = sanitizeString(req.body.content, 5000);
  if (isAdminOrAbove(req.user)) {
    if (req.body?.pinned !== undefined) post.pinned = Boolean(req.body.pinned);
    if (req.body?.approved !== undefined) post.approved = Boolean(req.body.approved);
  }
  post.editedAt = new Date();
  await post.save();
  emitByVisibility(post.visibility, 'wall:post:updated', { _id: post._id, title: post.title, content: post.content, pinned: post.pinned, approved: post.approved, editedAt: post.editedAt });
  return sendSuccess(res, post, 'Post updated.');
}

export async function deletePost(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid post ID.', 400, 'INVALID_ID');
  const post = await Post.findById(req.params.id).populate('media');
  if (!post) return sendError(res, 'Post not found.', 404, 'NOT_FOUND');
  if (!canModifyOwnedResource(req.user, post.author, { allowAdmin: true })) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }

  for (const m of post.media || []) {
    await deleteFromCloudinary(m);
    await Media.findByIdAndDelete(m._id);
  }
  await Comment.deleteMany({ post: post._id });
  await Reaction.deleteMany({ targetType: 'post', targetId: post._id });
  if (post.linkedPoll) {
    await Vote.deleteMany({ poll: post.linkedPoll });
    await Poll.findByIdAndDelete(post.linkedPoll);
  }
  if (post.linkedEvent) {
    await RSVP.deleteMany({ event: post.linkedEvent });
    await Event.findByIdAndDelete(post.linkedEvent);
  }
  await Post.findByIdAndDelete(post._id);

  emitByVisibility(post.visibility, 'wall:post:deleted', { _id: post._id });
  await logActivity({
    req,
    actor: req.user,
    action: 'POST_DELETED',
    resourceType: 'Post',
    resourceId: post._id,
    summary: `Deleted post (${post.type}, ${post.visibility}).`,
  });
  return sendSuccess(res, null, 'Post deleted.');
}
