import { z } from 'zod';
import { User } from '../models/User.js';
import { HomeMemory } from '../models/HomeMemory.js';
import { GalleryFolder } from '../models/GalleryFolder.js';
import { Trip } from '../models/Trip.js';
import { Post } from '../models/Post.js';
import { Poll } from '../models/Poll.js';
import { Message } from '../models/Message.js';
import { PrivateFolder } from '../models/PrivateFolder.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { hashPassword } from '../utils/crypto.js';
import { canDeleteOrSuspendUser, canManageRole, isSuperAdmin } from '../utils/permissions.js';
import { isValidObjectId } from '../utils/validators.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { logActivity } from '../services/activityLogService.js';

const createMemberSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(1).max(80),
  nickname: z.string().min(1).max(40),
  password: z.string().min(10, 'Initial password must be at least 10 characters.'),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

export async function getAdminOverview(_req, res) {
  const [members, homeMemories, galleryFolders, trips, posts, polls, messages, vaultFolders] =
    await Promise.all([
      User.countDocuments({}),
      HomeMemory.countDocuments({}),
      GalleryFolder.countDocuments({}),
      Trip.countDocuments({}),
      Post.countDocuments({}),
      Poll.countDocuments({}),
      Message.countDocuments({ deleted: false }),
      PrivateFolder.countDocuments({}),
    ]);
  return sendSuccess(res, {
    members,
    homeMemories,
    galleryFolders,
    trips,
    posts,
    polls,
    messages,
    vaultFolders,
  });
}

export async function listAllUsersSuperAdmin(_req, res) {
  const users = await User.find({}).sort({ role: 1, createdAt: 1 }).lean();
  return sendSuccess(res, users);
}

export async function createMember(req, res) {
  if (!isSuperAdmin(req.user)) {
    return sendError(res, 'Only the Super Admin can register new members or admins.', 403, 'SUPER_ADMIN_ONLY');
  }
  const parsed = createMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid member data.', 400, 'VALIDATION_ERROR');
  }

  const email = parsed.data.email.trim().toLowerCase();
  const exists = await User.findOne({ email }).lean();
  if (exists) {
    return sendError(res, 'An account with this email already exists.', 409, 'DUPLICATE_EMAIL');
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await User.create({
    email,
    passwordHash,
    role: parsed.data.role,
    fullName: parsed.data.fullName,
    nickname: parsed.data.nickname,
    accentColor: parsed.data.accentColor || '#A855F7',
    mustChangePassword: true,
    createdBy: req.user._id,
  });

  await logActivity({
    req,
    actor: req.user,
    action: 'MEMBER_CREATED',
    resourceType: 'User',
    resourceId: user._id,
    summary: `Registered ${user.role} account for ${user.fullName} (${user.email}).`,
  });
  return sendSuccess(res, user.toSafeJSON(), `${user.nickname} added to JANSEVASAMITI.`, 201);
}

export async function changeMemberRole(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid user ID.', 400, 'INVALID_ID');
  const target = await User.findById(req.params.id);
  const newRole = req.body?.role;
  const check = canManageRole(req.user, target, newRole);
  if (!check.allowed) {
    return sendError(res, check.reason, 403, 'ROLE_CHANGE_DENIED');
  }

  const previousRole = target.role;
  target.role = newRole;
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();

  await RefreshSession.updateMany({ user: target._id }, { $set: { revoked: true, revokedAt: new Date() } });
  await logActivity({
    req,
    actor: req.user,
    action: 'ROLE_CHANGED',
    resourceType: 'User',
    resourceId: target._id,
    summary: `Changed ${target.email} role from ${previousRole} to ${newRole}.`,
  });
  return sendSuccess(res, target.toSafeJSON(), `Role updated to ${newRole}.`);
}

export async function toggleSuspendMember(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid user ID.', 400, 'INVALID_ID');
  const target = await User.findById(req.params.id);
  const check = canDeleteOrSuspendUser(req.user, target);
  if (!check.allowed) {
    return sendError(res, check.reason, 403, 'ACTION_DENIED');
  }

  target.suspended = !target.suspended;
  if (target.suspended) {
    target.tokenVersion = (target.tokenVersion || 0) + 1;
    await RefreshSession.updateMany({ user: target._id }, { $set: { revoked: true, revokedAt: new Date() } });
  }
  await target.save();

  await logActivity({
    req,
    actor: req.user,
    action: target.suspended ? 'MEMBER_SUSPENDED' : 'MEMBER_REACTIVATED',
    resourceType: 'User',
    resourceId: target._id,
    summary: `${target.suspended ? 'Suspended' : 'Reactivated'} ${target.email}.`,
  });
  return sendSuccess(res, target.toSafeJSON(), target.suspended ? 'Account suspended.' : 'Account reactivated.');
}

export async function resetMemberPassword(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid user ID.', 400, 'INVALID_ID');
  const target = await User.findById(req.params.id);
  if (!target) return sendError(res, 'User not found.', 404, 'NOT_FOUND');
  if (target.isPrimarySuperAdmin && String(target._id) !== String(req.user._id)) {
    return sendError(res, 'Cannot reset the primary Super Admin password.', 403, 'FORBIDDEN');
  }
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 10) {
    return sendError(res, 'Temporary password must be at least 10 characters.', 400, 'VALIDATION_ERROR');
  }
  target.passwordHash = await hashPassword(newPassword);
  target.mustChangePassword = true;
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();
  await RefreshSession.updateMany({ user: target._id }, { $set: { revoked: true, revokedAt: new Date() } });

  await logActivity({
    req,
    actor: req.user,
    action: 'MEMBER_PASSWORD_RESET',
    resourceType: 'User',
    resourceId: target._id,
    summary: `Reset password for ${target.email} (forced change on next login).`,
  });
  return sendSuccess(res, null, 'Password reset. Member must change it on next login.');
}

export async function listActivityLogs(req, res) {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 100 });
  const [logs, total] = await Promise.all([
    ActivityLog.find({})
      .populate('actor', 'fullName nickname email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ActivityLog.countDocuments({}),
  ]);
  return sendSuccess(res, logs, 'OK', 200, buildPaginationMeta({ total, page, limit }));
}
