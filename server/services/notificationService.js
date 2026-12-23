import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

let ioInstance = null;

export function bindNotificationSocket(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

const PREF_KEY_BY_TYPE = {
  post: 'posts',
  announcement: 'announcements',
  poll: 'polls',
  event: 'events',
  mention: 'chatMentions',
  reply: 'posts',
  reaction: 'reactions',
  gallery: 'gallery',
  trip: 'trips',
  pinned_message: 'chatMentions',
  system: null,
};

export async function createNotifications({
  recipientIds = null,
  excludeUserId = null,
  actor = null,
  type,
  title,
  body = '',
  link = '',
  visibility = 'members',
}) {
  const query = { suspended: false };
  if (visibility === 'admins') {
    query.role = { $in: ['SUPER_ADMIN', 'ADMIN'] };
  }
  if (Array.isArray(recipientIds) && recipientIds.length > 0) {
    query._id = { $in: recipientIds };
  }

  const candidates = await User.find(query).select('_id role notificationPreferences').lean();
  const prefKey = PREF_KEY_BY_TYPE[type];
  const docs = [];

  for (const user of candidates) {
    if (excludeUserId && String(user._id) === String(excludeUserId)) continue;
    // Extra safety: never notify regular members of admin-only events
    if (visibility === 'admins' && !['SUPER_ADMIN', 'ADMIN'].includes(user.role)) continue;
    if (prefKey && user.notificationPreferences && user.notificationPreferences[prefKey] === false) {
      continue;
    }
    docs.push({
      recipient: user._id,
      actor: actor?._id || actor?.id || null,
      type,
      title: String(title).slice(0, 140),
      body: String(body).slice(0, 300),
      link,
      visibility,
      read: false,
    });
  }

  if (docs.length === 0) return [];
  const created = await Notification.insertMany(docs);

  if (ioInstance) {
    for (const notif of created) {
      ioInstance.to(`user:${notif.recipient}`).emit('notification:new', notif);
    }
  }
  return created;
}

export function emitByVisibility(visibility, eventName, payload) {
  if (!ioInstance) return;
  if (visibility === 'admins') {
    ioInstance.to('role:admins').emit(eventName, payload);
  } else {
    ioInstance.to('group:members').emit(eventName, payload);
  }
}
