import mongoose from 'mongoose';

const websiteSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'global' },
    groupName: { type: String, default: 'JANSEVASAMITI' },
    logoUrl: { type: String, default: '' },
    tagline: { type: String, default: '7 Idiots. Unlimited Memories.' },
    heroSubtitle: { type: String, default: 'Official Headquarters of Chaos.' },
    phrases: {
      type: [String],
      default: [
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
    },
    emptyStates: {
      home: { type: String, default: "The lore hasn't been uploaded yet." },
      gallery: { type: String, default: 'No folders yet. Someone drop the school kaand pics.' },
      trips: { type: String, default: 'Plans Bante Hain, Execute Nahi Hote. Zero trips uploaded.' },
      vault: { type: String, default: 'Vault is clean. No classified evidence stored yet.' },
      wall: { type: String, default: 'Silence before the storm. Aaj kya kaand hua?' },
      chat: { type: String, default: '7 Log, 700 Problems. Start the bakchodi.' },
    },
    navLabels: {
      home: { type: String, default: 'Home' },
      gallery: { type: String, default: 'Gallery' },
      trips: { type: String, default: 'Trips' },
      chat: { type: String, default: 'The Adda' },
      wall: { type: String, default: 'The Wall' },
      vault: { type: String, default: 'Secret Vault' },
      admin: { type: String, default: 'Control Room' },
      profile: { type: String, default: 'My Profile' },
    },
    roleLabels: {
      SUPER_ADMIN: { type: String, default: 'The Supreme Bakchod' },
      ADMIN: { type: String, default: 'Chaos Manager' },
      MEMBER: { type: String, default: 'Certified Legend' },
    },
    stickers: {
      type: [String],
      default: ['7/7 LEGENDS', 'NO CONTEXT', 'CERTIFIED CHAOS', 'SCHOOL GANG', 'TOP SECRET', 'FULL SEND'],
    },
    theme: {
      bg: { type: String, default: '#111111' },
      acidGreen: { type: String, default: '#CCFF00' },
      electricPurple: { type: String, default: '#A855F7' },
      hotPink: { type: String, default: '#FF4081' },
      orange: { type: String, default: '#FF8A00' },
      offWhite: { type: String, default: '#F5F5F0' },
    },
    // Super-admin controlled global switches
    chatEnabled: { type: Boolean, default: true },
    postingEnabled: { type: Boolean, default: true },
    requirePostApproval: { type: Boolean, default: false },
    allowDownloadsGlobal: { type: Boolean, default: true },
    maxUploadSizeMb: { type: Number, default: 25, min: 1, max: 100 },
    requireVaultPasswordReentry: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const WebsiteSettings = mongoose.model('WebsiteSettings', websiteSettingsSchema);
