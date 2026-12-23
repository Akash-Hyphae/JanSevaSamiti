import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { requireAdmin, requireAuth, requirePasswordChanged, requireSuperAdmin } from '../middleware/auth.js';
import { privateNoStore } from '../middleware/security.js';
import { uploadMultiple, validateUploadedFileContents } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import { streamAuthorizedMedia } from '../controllers/mediaController.js';
import {
  deleteMessage,
  editMessage,
  listMessages,
  listPinnedMessages,
  sendMessage,
  togglePinMessage,
} from '../controllers/chatController.js';
import { createPost, deletePost, listPosts, updatePost } from '../controllers/postController.js';
import { addComment, deleteComment } from '../controllers/commentController.js';
import { toggleReaction } from '../controllers/reactionController.js';
import { castVote, createPoll, deletePollAdmin, listPolls, updatePollAdmin } from '../controllers/pollController.js';
import { listEvents, respondToEvent } from '../controllers/eventController.js';
import {
  deleteNotification,
  listNotifications,
  markAllRead,
  markNotificationRead,
} from '../controllers/notificationController.js';
import { getSettings, updateSettings } from '../controllers/settingsController.js';
import {
  changeMemberRole,
  createMember,
  getAdminOverview,
  listActivityLogs,
  listAllUsersSuperAdmin,
  resetMemberPassword,
  toggleSuspendMember,
} from '../controllers/adminController.js';

export const mediaRouter = Router();
mediaRouter.use(privateNoStore, requireAuth, requirePasswordChanged);
mediaRouter.get('/:id/stream', asyncHandler(streamAuthorizedMedia));

export const chatRouter = Router();
chatRouter.use(requireAuth, requirePasswordChanged);
chatRouter.get('/messages', asyncHandler(listMessages));
chatRouter.get('/pinned', asyncHandler(listPinnedMessages));
chatRouter.post(
  '/messages',
  uploadLimiter,
  uploadMultiple('files', 6, 25),
  validateUploadedFileContents,
  asyncHandler(sendMessage)
);
chatRouter.patch('/messages/:id', asyncHandler(editMessage));
chatRouter.delete('/messages/:id', asyncHandler(deleteMessage));
chatRouter.post('/messages/:id/pin', requireAdmin, asyncHandler(togglePinMessage));

export const postRouter = Router();
postRouter.use(privateNoStore, requireAuth, requirePasswordChanged);
postRouter.get('/', asyncHandler(listPosts));
postRouter.post(
  '/',
  uploadLimiter,
  uploadMultiple('files', 10, 25),
  validateUploadedFileContents,
  asyncHandler(createPost)
);
postRouter.patch('/:id', asyncHandler(updatePost));
postRouter.delete('/:id', asyncHandler(deletePost));

export const commentRouter = Router();
commentRouter.use(requireAuth, requirePasswordChanged);
commentRouter.post('/:postId', asyncHandler(addComment));
commentRouter.delete('/:id', asyncHandler(deleteComment));

export const reactionRouter = Router();
reactionRouter.use(requireAuth, requirePasswordChanged);
reactionRouter.post('/toggle', asyncHandler(toggleReaction));

export const pollRouter = Router();
pollRouter.use(requireAuth, requirePasswordChanged);
pollRouter.get('/', asyncHandler(listPolls));
pollRouter.post('/', asyncHandler(createPoll));
pollRouter.post('/:id/vote', asyncHandler(castVote));
pollRouter.patch('/:id', requireAdmin, asyncHandler(updatePollAdmin));
pollRouter.delete('/:id', requireAdmin, asyncHandler(deletePollAdmin));

export const eventRouter = Router();
eventRouter.use(requireAuth, requirePasswordChanged);
eventRouter.get('/', asyncHandler(listEvents));
eventRouter.post('/:id/rsvp', asyncHandler(respondToEvent));

export const notificationRouter = Router();
notificationRouter.use(privateNoStore, requireAuth, requirePasswordChanged);
notificationRouter.get('/', asyncHandler(listNotifications));
notificationRouter.post('/read-all', asyncHandler(markAllRead));
notificationRouter.patch('/:id/read', asyncHandler(markNotificationRead));
notificationRouter.delete('/:id', asyncHandler(deleteNotification));

export const settingsRouter = Router();
settingsRouter.get('/', asyncHandler(getSettings));
settingsRouter.patch('/', requireAuth, requirePasswordChanged, requireAdmin, asyncHandler(updateSettings));

export const adminRouter = Router();
adminRouter.use(privateNoStore, requireAuth, requirePasswordChanged, requireAdmin);
adminRouter.get('/overview', asyncHandler(getAdminOverview));
adminRouter.get('/users', requireSuperAdmin, asyncHandler(listAllUsersSuperAdmin));
adminRouter.post('/users', requireSuperAdmin, asyncHandler(createMember));
adminRouter.patch('/users/:id/role', requireSuperAdmin, asyncHandler(changeMemberRole));
adminRouter.patch('/users/:id/suspend', requireSuperAdmin, asyncHandler(toggleSuspendMember));
adminRouter.post('/users/:id/reset-password', requireSuperAdmin, asyncHandler(resetMemberPassword));

export const activityLogRouter = Router();
activityLogRouter.use(privateNoStore, requireAuth, requirePasswordChanged, requireSuperAdmin);
activityLogRouter.get('/', asyncHandler(listActivityLogs));
