import { Bell, CheckCheck, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext.jsx';
import { formatRelativeTime } from '../utils/constants.js';

export function NotificationsDrawer({ open, onClose }) {
  const { notifications, unreadCount, markRead, markAllRead, removeNotification } = useSocket();
  const navigate = useNavigate();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs" onClick={onClose}>
      <aside
        aria-label="Notifications"
        className="flex h-full w-full max-w-sm flex-col border-l-2 border-[#CCFF00] bg-[#141414] text-[#F5F5F0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/15 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#CCFF00]" />
            <h2 className="font-display text-xl tracking-wide">ALERTS</h2>
            {unreadCount > 0 && (
              <span className="border border-black bg-[#FF4081] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                aria-label="Mark all notifications read"
                className="flex items-center gap-1 border border-white/25 px-2.5 py-1.5 text-xs font-semibold hover:border-[#CCFF00] hover:text-[#CCFF00]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Read all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="flex h-9 w-9 items-center justify-center border border-white/25 hover:border-[#FF4081] hover:text-[#FF4081]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {notifications.length === 0 ? (
            <div className="mt-12 text-center">
              <p className="font-marker text-lg text-[#F5F5F0]/60">No drama right now.</p>
              <p className="mt-1 text-xs text-[#F5F5F0]/40">Quiet before the next plan fails.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n._id}
                  className={`border-2 p-3 transition-colors ${
                    n.read ? 'border-white/10 bg-[#1A1A1A]/60' : 'border-[#CCFF00] bg-[#1E1E1E]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      className="flex-1 text-left"
                      onClick={() => {
                        if (!n.read) markRead(n._id);
                        if (n.link) {
                          navigate(n.link);
                          onClose();
                        }
                      }}
                    >
                      <p className="text-sm font-bold text-[#F5F5F0]">{n.title}</p>
                      {n.body && <p className="mt-1 text-xs text-[#F5F5F0]/70">{n.body}</p>}
                      <p className="mt-1.5 text-[11px] text-[#CCFF00]/80">
                        {formatRelativeTime(n.createdAt)}
                        {n.visibility === 'admins' ? ' · Admin Only' : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={() => removeNotification(n._id)}
                      className="p-1 text-[#F5F5F0]/40 hover:text-[#FF4081]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
