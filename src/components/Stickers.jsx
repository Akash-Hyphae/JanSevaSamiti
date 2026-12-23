import { motion } from 'framer-motion';

export function TapeStrip({ color = '#CCFF00', className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none block h-5 w-20 opacity-85 border border-black/20 ${className}`}
      style={{ backgroundColor: color, transform: 'rotate(-2deg)' }}
    />
  );
}

export function DoodleArrow({ color = '#CCFF00', className = '' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 40"
      fill="none"
      className={`pointer-events-none ${className}`}
    >
      <path
        d="M4 28 C25 8, 60 8, 88 22"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="2 0"
      />
      <path
        d="M76 11 L90 22 L75 30"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChaosLoader({ label = 'Loading the lore...' }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 p-8">
      <div className="flex items-center gap-2">
        {['#CCFF00', '#A855F7', '#FF4081', '#FF8A00'].map((c, i) => (
          <motion.span
            key={c}
            className="block h-4 w-4 border-2 border-black"
            style={{ backgroundColor: c }}
            animate={{ y: [0, -14, 0], rotate: [0, 90, 180] }}
            transition={{ duration: 0.75, repeat: Infinity, delay: i * 0.12 }}
          />
        ))}
      </div>
      <p className="font-marker text-lg text-[#F5F5F0]/80">{label}</p>
    </div>
  );
}

export function Avatar({ user, size = 'md', showOnline = false, isOnline = false }) {
  const sizes = {
    xs: 'h-7 w-7 text-[11px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-16 w-16 text-lg',
    xl: 'h-24 w-24 text-2xl',
  };
  const initials = (user?.nickname || user?.fullName || 'JS')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className={`relative inline-flex shrink-0 ${sizes[size] || sizes.md}`}>
      {user?.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={user.nickname || user.fullName || 'Member avatar'}
          referrerPolicy="no-referrer"
          className="h-full w-full rounded-sm border-2 border-black object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center rounded-sm border-2 border-black font-display tracking-wide text-[#111111]"
          style={{ backgroundColor: user?.accentColor || '#CCFF00' }}
        >
          {initials}
        </div>
      )}
      {showOnline && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-[#111111] ${
            isOnline ? 'bg-[#CCFF00]' : 'bg-zinc-600'
          }`}
        />
      )}
    </div>
  );
}

export function EmptyStateBox({ title, message, action }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center border-2 border-[#F5F5F0]/25 bg-[#1A1A1A] p-10 text-center brutal-shadow-lime">
      <div className="mb-4 border-2 border-black bg-[#CCFF00] px-4 py-1 font-display text-sm tracking-widest text-[#111111]">
        {title}
      </div>
      <p className="font-marker text-2xl text-[#F5F5F0] md:text-3xl">{message}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
