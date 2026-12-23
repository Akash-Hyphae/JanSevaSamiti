import { Notification } from '../models/Notification.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId } from '../utils/validators.js';
import { sendError, sendSuccess } from '../utils/response.js';

export async function listNotifications(req, res) {
  const filter = { recipient: req.user._id };
  if (!isAdminOrAbove(req.user)) {
    filter.visibility = 'members';
  }
  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .populate('actor', 'fullName nickname avatarUrl accentColor')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Notification.countDocuments({ ...filter, read: false }),
  ]);
  return sendSuccess(res, { notifications, unreadCount });
}

export async function markNotificationRead(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid ID.', 400, 'INVALID_ID');
  await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { $set: { read: true, readAt: new Date() } }
  );
  return sendSuccess(res, null, 'Marked as read.');
}

export async function markAllRead(req, res) {
  await Notification.updateMany(
    { recipient: req.user._id, read: false },
    { $set: { read: true, readAt: new Date() } }
  );
  return sendSuccess(res, null, 'All notifications cleared.');
}

export async function deleteNotification(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid ID.', 400, 'INVALID_ID');
  await Notification.findOneAndDelete({ _id: req.params.id, recipient: req.user._id });
  return sendSuccess(res, null, 'Notification deleted.');
}
