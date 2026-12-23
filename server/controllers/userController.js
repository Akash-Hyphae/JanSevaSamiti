import { z } from 'zod';
import { User } from '../models/User.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidObjectId } from '../utils/validators.js';
import { deleteFromCloudinary, uploadBufferToCloudinary } from '../services/cloudinaryService.js';

const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(80).optional(),
  nickname: z.string().min(1).max(40).optional(),
  bio: z.string().max(400).optional(),
  favouriteDialogue: z.string().max(200).optional(),
  currentMood: z.string().max(60).optional(),
  customStatus: z.string().max(100).optional(),
  birthday: z.string().nullable().optional(),
  interests: z.array(z.string().max(40)).max(12).optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  notificationPreferences: z
    .object({
      posts: z.boolean().optional(),
      announcements: z.boolean().optional(),
      polls: z.boolean().optional(),
      events: z.boolean().optional(),
      chatMentions: z.boolean().optional(),
      reactions: z.boolean().optional(),
      gallery: z.boolean().optional(),
      trips: z.boolean().optional(),
    })
    .optional(),
});

export async function listMembers(_req, res) {
  const members = await User.find({ suspended: false })
    .select('fullName nickname role avatarUrl coverUrl bio favouriteDialogue currentMood customStatus birthday interests accentColor isOnline lastSeenAt createdAt')
    .sort({ role: 1, fullName: 1 })
    .lean();
  return sendSuccess(res, members);
}

export async function getMemberById(req, res) {
  if (!isValidObjectId(req.params.id)) {
    return sendError(res, 'Invalid member ID.', 400, 'INVALID_ID');
  }
  const member = await User.findById(req.params.id).select(
    'fullName nickname role avatarUrl coverUrl bio favouriteDialogue currentMood customStatus birthday interests accentColor isOnline lastSeenAt createdAt suspended'
  );
  if (!member) {
    return sendError(res, 'Member not found.', 404, 'NOT_FOUND');
  }
  return sendSuccess(res, member);
}

export async function updateMyProfile(req, res) {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, parsed.error.issues[0]?.message || 'Invalid profile data.', 400, 'VALIDATION_ERROR');
  }

  const data = parsed.data;
  const user = req.user;
  if (data.fullName !== undefined) user.fullName = data.fullName;
  if (data.nickname !== undefined) user.nickname = data.nickname;
  if (data.bio !== undefined) user.bio = data.bio;
  if (data.favouriteDialogue !== undefined) user.favouriteDialogue = data.favouriteDialogue;
  if (data.currentMood !== undefined) user.currentMood = data.currentMood;
  if (data.customStatus !== undefined) user.customStatus = data.customStatus;
  if (data.birthday !== undefined) user.birthday = data.birthday ? new Date(data.birthday) : null;
  if (data.interests !== undefined) user.interests = data.interests;
  if (data.accentColor !== undefined) user.accentColor = data.accentColor;
  if (data.notificationPreferences) {
    user.notificationPreferences = {
      ...user.notificationPreferences?.toObject?.(),
      ...data.notificationPreferences,
    };
  }

  await user.save();
  return sendSuccess(res, user.toSafeJSON(), 'Profile updated.');
}

export async function uploadProfileImage(req, res) {
  const kind = req.params.kind;
  if (!['avatar', 'cover'].includes(kind)) {
    return sendError(res, 'Image kind must be avatar or cover.', 400, 'INVALID_KIND');
  }
  if (!req.file) {
    return sendError(res, 'No image file provided.', 400, 'NO_FILE');
  }
  if (!req.file.mimetype.startsWith('image/')) {
    return sendError(res, 'Only image files are allowed for profile photos.', 400, 'INVALID_FILE_TYPE');
  }

  const uploaded = await uploadBufferToCloudinary(req.file, { scope: 'profile', isPrivate: false });
  const prevPublicId = kind === 'avatar' ? req.user.avatarPublicId : req.user.coverPublicId;
  if (prevPublicId) {
    await deleteFromCloudinary({ cloudinaryPublicId: prevPublicId, resourceType: 'image', cloudinaryType: 'upload' });
  }

  if (kind === 'avatar') {
    req.user.avatarUrl = uploaded.url;
    req.user.avatarPublicId = uploaded.cloudinaryPublicId;
  } else {
    req.user.coverUrl = uploaded.url;
    req.user.coverPublicId = uploaded.cloudinaryPublicId;
  }
  await req.user.save();
  return sendSuccess(res, req.user.toSafeJSON(), `Profile ${kind} updated.`);
}
