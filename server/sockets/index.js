import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId } from '../utils/validators.js';
import { isDbConnected } from '../config/db.js';
import { bindNotificationSocket } from '../services/notificationService.js';

const onlineSocketsByUser = new Map(); // userId -> Set(socketId)

function parseCookieHeader(cookieHeader = '') {
  const out = {};
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = decodeURIComponent(pair.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function getOnlineUserIds() {
  return [...onlineSocketsByUser.keys()];
}

export function initSockets(io) {
  bindNotificationSocket(io);

  // Strict server-side Socket.IO authentication middleware
  io.use(async (socket, next) => {
    try {
      if (!isDbConnected()) {
        return next(new Error('DATABASE_UNAVAILABLE'));
      }
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || '');
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '') ||
        cookies.jss_access;

      if (!token) return next(new Error('AUTH_REQUIRED'));
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub).select(
        'fullName nickname role avatarUrl accentColor suspended tokenVersion'
      );
      if (!user || user.suspended || (user.tokenVersion || 0) !== (payload.tv || 0)) {
        return next(new Error('AUTH_INVALID'));
      }
      socket.user = user;
      next();
    } catch {
      next(new Error('AUTH_INVALID'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.user;
    const userId = String(user._id);

    // Join strictly authorized rooms derived from verified DB user
    socket.join('group:members');
    socket.join(`user:${userId}`);
    if (isAdminOrAbove(user)) {
      socket.join('role:admins');
    }

    if (!onlineSocketsByUser.has(userId)) {
      onlineSocketsByUser.set(userId, new Set());
    }
    onlineSocketsByUser.get(userId).add(socket.id);

    await User.findByIdAndUpdate(userId, { isOnline: true, lastSeenAt: new Date() }).catch(() => {});
    io.to('group:members').emit('presence:update', { onlineUserIds: getOnlineUserIds() });

    socket.on('chat:typing:start', () => {
      socket.to('group:members').emit('chat:typing', {
        userId,
        nickname: user.nickname,
        isTyping: true,
      });
    });

    socket.on('chat:typing:stop', () => {
      socket.to('group:members').emit('chat:typing', {
        userId,
        nickname: user.nickname,
        isTyping: false,
      });
    });

    socket.on('chat:read', async (payload = {}) => {
      try {
        const messageIds = Array.isArray(payload.messageIds)
          ? payload.messageIds.filter((id) => isValidObjectId(id)).slice(0, 100)
          : [];
        if (!messageIds.length) return;
        await Message.updateMany(
          { _id: { $in: messageIds }, readBy: { $ne: user._id } },
          { $addToSet: { readBy: user._id } }
        );
        socket.to('group:members').emit('chat:read:update', { userId, messageIds });
      } catch {
        // Swallow malformed read receipts silently
      }
    });

    socket.on('disconnect', async () => {
      const set = onlineSocketsByUser.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineSocketsByUser.delete(userId);
          await User.findByIdAndUpdate(userId, { isOnline: false, lastSeenAt: new Date() }).catch(() => {});
        }
      }
      io.to('group:members').emit('presence:update', { onlineUserIds: getOnlineUserIds() });
    });
  });
}
