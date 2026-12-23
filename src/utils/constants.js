export const DEFAULT_SETTINGS = {
  groupName: 'JANSEVASAMITI',
  logoUrl: '',
  tagline: '7 Idiots. Unlimited Memories.',
  heroSubtitle: 'Official Headquarters of Chaos.',
  phrases: [
    '7 Idiots. Unlimited Memories.',
    'Official Headquarters of Chaos.',
    'Certified Bakchod Since School.',
    'School Khatam, Bakchodi Nahi.',
    'No Context. Just Vibes.',
    'Plans Bante Hain, Execute Nahi Hote.',
    'What Happens Here, Stays Here.',
    'The Lore Never Ends.',
    'Attendance: 7/7 Legends.',
    'Internet Ke Sabse Velle Log.',
  ],
  emptyStates: {
    home: "The lore hasn't been uploaded yet.",
    gallery: 'No folders yet. Someone drop the school kaand pics.',
    trips: 'Plans Bante Hain, Execute Nahi Hote. Zero trips uploaded.',
    vault: 'Vault is clean. No classified evidence stored yet.',
    wall: 'Silence before the storm. Aaj kya kaand hua?',
    chat: '7 Log, 700 Problems. Start the bakchodi.',
  },
  navLabels: {
    home: 'Home',
    gallery: 'Gallery',
    trips: 'Trips',
    chat: 'The Adda',
    wall: 'The Wall',
    vault: 'Secret Vault',
    admin: 'Control Room',
    profile: 'My Profile',
  },
  roleLabels: {
    SUPER_ADMIN: 'The Supreme Bakchod',
    ADMIN: 'Chaos Manager',
    MEMBER: 'Certified Legend',
  },
  stickers: ['7/7 LEGENDS', 'NO CONTEXT', 'CERTIFIED CHAOS', 'SCHOOL GANG', 'TOP SECRET', 'FULL SEND'],
  chatEnabled: true,
  postingEnabled: true,
  requirePostApproval: false,
  allowDownloadsGlobal: true,
  maxUploadSizeMb: 25,
  requireVaultPasswordReentry: true,
};

export const REACTION_EMOJIS = ['🔥', '😂', '💀', '❤️', '👑', '🫡', '😭', '🤯'];

export const ACCENT_COLORS = ['#CCFF00', '#A855F7', '#FF4081', '#FF8A00', '#38BDF8', '#22C55E', '#FACC15'];

export const POST_TYPES = [
  { id: 'general', label: 'Update', color: '#F5F5F0' },
  { id: 'announcement', label: 'Announcement', color: '#CCFF00' },
  { id: 'event', label: 'Get-Together', color: '#FF8A00' },
  { id: 'trip', label: 'Trip Plan', color: '#A855F7' },
  { id: 'news', label: 'Breaking News', color: '#F5F5F0' },
  { id: 'meme', label: 'Meme', color: '#FF4081' },
  { id: 'photo', label: 'Photo', color: '#CCFF00' },
  { id: 'video', label: 'Video', color: '#A855F7' },
  { id: 'poll', label: 'Poll', color: '#FF8A00' },
  { id: 'thought', label: 'Random Thought', color: '#FF4081' },
];

export const RSVP_OPTIONS = [
  { id: 'going', label: 'Aa Raha Hoon', color: '#CCFF00', text: '#111111' },
  { id: 'maybe', label: 'Dekhta Hoon', color: '#FF8A00', text: '#111111' },
  { id: 'not_going', label: 'Nahi Aa Paunga', color: '#FF4081', text: '#FFFFFF' },
];

export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getInitials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'JS';
}

export function getRoleLabel(role, settings) {
  return settings?.roleLabels?.[role] || DEFAULT_SETTINGS.roleLabels[role] || 'Certified Legend';
}

export function isAdminRole(role) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function isSuperAdminRole(role) {
  return role === 'SUPER_ADMIN';
}
