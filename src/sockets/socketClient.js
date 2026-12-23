import { io } from 'socket.io-client';
import { getAccessToken } from '../services/api.js';

function resolveSocketUrl() {
  const raw = (import.meta.env.VITE_SOCKET_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return window.location.origin;
  return raw.endsWith('/api') ? raw.slice(0, -4) : raw;
}

const SOCKET_URL = resolveSocketUrl();

let socket = null;

export function connectSocket() {
  const token = getAccessToken();
  if (!token) return null;
  if (socket && socket.connected) return socket;

  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  socket = io(SOCKET_URL, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
