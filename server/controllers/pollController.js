import { Poll } from '../models/Poll.js';
import { Vote } from '../models/Vote.js';
import { computePollResults, validatePollVote } from '../utils/pollLogic.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { createNotifications, emitByVisibility } from '../services/notificationService.js';

export async function listPolls(req, res) {
  const isAdmin = isAdminOrAbove(req.user);
  const filter = isAdmin ? {} : { visibility: 'members' };
  const polls = await Poll.find(filter)
    .populate('createdBy', 'fullName nickname avatarUrl accentColor')
    .sort({ pinned: -1, createdAt: -1 })
    .lean();

  const votes = await Vote.find({ poll: { $in: polls.map((p) => p._id) } })
    .populate('user', 'fullName nickname avatarUrl accentColor')
    .lean();

  const votesByPoll = new Map();
  for (const v of votes) {
    const k = String(v.poll);
    if (!votesByPoll.has(k)) votesByPoll.set(k, []);
    votesByPoll.get(k).push(v);
  }

  return sendSuccess(
    res,
    polls.map((poll) => ({
      ...poll,
      results: computePollResults(poll, votesByPoll.get(String(poll._id)) || [], req.user._id),
    }))
  );
}

export async function createPoll(req, res) {
  const question = sanitizeString(req.body?.question, 240);
  const options = Array.isArray(req.body?.options)
    ? req.body.options.map((o) => sanitizeString(o, 120)).filter(Boolean)
    : [];
  if (!question || options.length < 2) {
    return sendError(res, 'Poll needs a question and at least 2 options.', 400, 'VALIDATION_ERROR');
  }

  const visibility = req.body?.visibility === 'admins' ? 'admins' : 'members';
  if (visibility === 'admins' && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Only admins can create private polls.', 403, 'ADMIN_ONLY');
  }

  const poll = await Poll.create({
    question,
    options: options.slice(0, 12),
    allowMultiple: Boolean(req.body?.allowMultiple),
    isAnonymous: Boolean(req.body?.isAnonymous),
    deadline: req.body?.deadline ? new Date(req.body.deadline) : null,
    visibility,
    createdBy: req.user._id,
  });

  await createNotifications({
    excludeUserId: req.user._id,
    actor: req.user,
    type: 'poll',
    title: `New Poll: ${question}`,
    body: `${req.user.nickname} wants your vote.`,
    link: '/wall?tab=polls',
    visibility,
  });

  return sendSuccess(res, { ...poll.toObject(), results: computePollResults(poll, [], req.user._id) }, 'Poll created.', 201);
}

export async function castVote(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid poll ID.', 400, 'INVALID_ID');
  const poll = await Poll.findById(req.params.id).lean();
  if (!poll) return sendError(res, 'Poll not found.', 404, 'NOT_FOUND');
  if (poll.visibility === 'admins' && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }

  const validation = validatePollVote({ poll, optionIndexes: req.body?.optionIndexes });
  if (!validation.ok) {
    return sendError(res, validation.error, 400, 'INVALID_VOTE');
  }

  await Vote.findOneAndUpdate(
    { poll: poll._id, user: req.user._id },
    { $set: { optionIndexes: validation.normalizedIndexes } },
    { upsert: true, new: true }
  );

  const votes = await Vote.find({ poll: poll._id })
    .populate('user', 'fullName nickname avatarUrl accentColor')
    .lean();

  // Never include caller-specific myVote in broadcast payload
  const broadcastResults = computePollResults(poll, votes, null);
  emitByVisibility(poll.visibility, 'poll:updated', { pollId: poll._id, results: broadcastResults });

  return sendSuccess(
    res,
    { pollId: poll._id, results: computePollResults(poll, votes, req.user._id) },
    'Vote Registered, Democracy Zindabad.'
  );
}

export async function updatePollAdmin(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid poll ID.', 400, 'INVALID_ID');
  const poll = await Poll.findById(req.params.id);
  if (!poll) return sendError(res, 'Poll not found.', 404, 'NOT_FOUND');
  if (req.body?.closed !== undefined) poll.closed = Boolean(req.body.closed);
  if (req.body?.pinned !== undefined) poll.pinned = Boolean(req.body.pinned);
  await poll.save();
  emitByVisibility(poll.visibility, 'poll:status', { pollId: poll._id, closed: poll.closed, pinned: poll.pinned });
  return sendSuccess(res, poll, 'Poll updated.');
}

export async function deletePollAdmin(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid poll ID.', 400, 'INVALID_ID');
  const poll = await Poll.findById(req.params.id);
  if (!poll) return sendError(res, 'Poll not found.', 404, 'NOT_FOUND');
  await Vote.deleteMany({ poll: poll._id });
  await Poll.findByIdAndDelete(poll._id);
  return sendSuccess(res, null, 'Poll deleted.');
}
