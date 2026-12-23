import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Camera,
  Compass,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { Avatar } from '../components/Stickers.jsx';
import { NotificationsDrawer } from '../components/NotificationsDrawer.jsx';
import { isAdminRole } from '../utils/constants.js';

export function AppLayout() {
  const { user, settings, logout } = useAuth();
  const { unreadCount, onlineUserIds } = useSocket();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = isAdminRole(user?.role);
  const labels = settings?.navLabels || {};
  const isMeOnline = onlineUserIds.includes(String(user?._id));

  const navItems = [
    { to: '/', label: labels.home || 'Home', icon: Home, end: true },
    { to: '/gallery', label: labels.gallery || 'Gallery', icon: Camera },
    { to: '/trips', label: labels.trips || 'Trips', icon: Compass },
    { to: '/chat', label: labels.chat || 'The Adda', icon: MessageSquare },
    { to: '/wall', label: labels.wall || 'The Wall', icon: Newspaper },
    ...(isAdmin
      ? [
          { to: '/vault', label: labels.vault || 'Secret Vault', icon: Lock, danger: true },
          { to: '/admin', label: labels.admin || 'Control Room', icon: LayoutDashboard, accent: true },
        ]
      : []),
    { to: '/profile', label: labels.profile || 'My Profile', icon: User },
  ];

  const primaryMobileItems = navItems.slice(0, 4);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#111111] bg-grain text-[#F5F5F0]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r-2 border-[#F5F5F0]/15 bg-[#141414] lg:flex">
        <div className="border-b-2 border-[#F5F5F0]/15 px-5 py-5">
          <NavLink to="/" className="group block">
            {settings?.logoUrl ? (
              <img src={settings.logoUrl} alt={settings.groupName} className="h-9 max-w-[180px] object-contain" />
            ) : (
              <span className="font-display text-3xl tracking-wider text-[#CCFF00] glitch-text">
                {settings?.groupName || 'JANSEVASAMITI'}
              </span>
            )}
          </NavLink>
          <p className="mt-1 font-marker text-xs text-[#F5F5F0]/65">
            {settings?.tagline || '7 Idiots. Unlimited Memories.'}
          </p>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
          {navItems.map(({ to, label, icon: Icon, end, danger, accent }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 border-2 px-3.5 py-2.5 text-sm font-bold whitespace-nowrap transition-transform duration-150 hover:translate-x-0.5 ${
                  isActive
                    ? danger
                      ? 'border-black bg-red-600 text-white brutal-shadow'
                      : 'border-black bg-[#CCFF00] text-[#111111] brutal-shadow'
                    : danger
                    ? 'border-transparent text-red-400 hover:border-red-500/40 hover:bg-red-950/30'
                    : accent
                    ? 'border-transparent text-[#FF8A00] hover:border-[#FF8A00]/40 hover:bg-[#1f1f1f]'
                    : 'border-transparent text-[#F5F5F0]/85 hover:border-white/20 hover:bg-[#1f1f1f]'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t-2 border-[#F5F5F0]/15 p-3">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="mb-3 flex w-full items-center justify-between border-2 border-white/20 bg-[#1A1A1A] px-3 py-2 text-xs font-bold hover:border-[#CCFF00]"
          >
            <span className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#CCFF00]" />
              Notifications
            </span>
            {unreadCount > 0 && (
              <span className="border border-black bg-[#FF4081] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <div className="flex items-center gap-3 border-2 border-white/15 bg-[#1A1A1A] p-2.5">
            <Avatar user={user} size="sm" showOnline isOnline={isMeOnline} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#F5F5F0]">{user?.nickname}</p>
              <p className="truncate text-[11px] text-[#CCFF00]">
                {user?.customStatus || (isMeOnline ? 'Online' : 'Lurking')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              title="Logout"
              className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/20 text-[#F5F5F0]/70 hover:border-[#FF4081] hover:text-[#FF4081]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar (compact, <= 15% sticky height cap) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-[#F5F5F0]/15 bg-[#141414]/95 px-4 py-3 backdrop-blur-xs lg:hidden">
        <NavLink to="/" className="font-display text-2xl tracking-wide text-[#CCFF00] whitespace-nowrap shrink-0">
          {settings?.groupName || 'JANSEVASAMITI'}
        </NavLink>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Open notifications"
            className="relative flex h-10 w-10 items-center justify-center border-2 border-white/20 bg-[#1A1A1A]"
          >
            <Bell className="h-4 w-4 text-[#CCFF00]" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 border border-black bg-[#FF4081] px-1 text-[10px] font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
            className="flex h-10 w-10 items-center justify-center border-2 border-black bg-[#CCFF00] text-[#111111]"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Expandable Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 lg:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="ml-auto flex h-full w-72 flex-col border-l-2 border-[#CCFF00] bg-[#141414] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar user={user} size="sm" showOnline isOnline={isMeOnline} />
                <div>
                  <p className="text-sm font-bold">{user?.nickname}</p>
                  <p className="text-[11px] text-[#CCFF00]">{isMeOnline ? 'Online' : 'Offline'}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center border border-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1.5 overflow-y-auto">
              {navItems.map(({ to, label, icon: Icon, end, danger }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 border-2 px-3 py-2.5 text-sm font-bold ${
                      isActive
                        ? danger
                          ? 'border-black bg-red-600 text-white'
                          : 'border-black bg-[#CCFF00] text-[#111111]'
                        : 'border-white/10 bg-[#1A1A1A] text-[#F5F5F0]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex w-full items-center justify-center gap-2 border-2 border-black bg-[#FF4081] py-2.5 text-sm font-bold text-white"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="min-h-screen pb-20 lg:pb-8 lg:pl-64">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t-2 border-[#F5F5F0]/20 bg-[#141414]/95 px-2 py-2 backdrop-blur-xs lg:hidden"
      >
        {primaryMobileItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-w-[60px] flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-bold whitespace-nowrap ${
                isActive ? 'text-[#CCFF00]' : 'text-[#F5F5F0]/65'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
        <NavLink
          to="/wall"
          className={({ isActive }) =>
            `flex min-w-[60px] flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-bold whitespace-nowrap ${
              isActive ? 'text-[#CCFF00]' : 'text-[#F5F5F0]/65'
            }`
          }
        >
          <Newspaper className="h-5 w-5" />
          <span>Wall</span>
        </NavLink>
      </nav>

      <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
