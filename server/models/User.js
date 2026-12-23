import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'ADMIN', 'MEMBER'],
      default: 'MEMBER',
      index: true,
    },
    isPrimarySuperAdmin: {
      type: Boolean,
      default: false,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    nickname: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    avatarUrl: { type: String, default: '' },
    avatarPublicId: { type: String, default: '' },
    coverUrl: { type: String, default: '' },
    coverPublicId: { type: String, default: '' },
    bio: { type: String, default: '', maxlength: 400 },
    favouriteDialogue: { type: String, default: '', maxlength: 200 },
    currentMood: { type: String, default: '', maxlength: 60 },
    customStatus: { type: String, default: '', maxlength: 100 },
    birthday: { type: Date, default: null },
    interests: { type: [String], default: [] },
    accentColor: { type: String, default: '#CCFF00' },
    mustChangePassword: { type: Boolean, default: false },
    suspended: { type: Boolean, default: false, index: true },
    tokenVersion: { type: Number, default: 0 },
    lastSeenAt: { type: Date, default: Date.now },
    isOnline: { type: Boolean, default: false },
    notificationPreferences: {
      posts: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true },
      polls: { type: Boolean, default: true },
      events: { type: Boolean, default: true },
      chatMentions: { type: Boolean, default: true },
      reactions: { type: Boolean, default: true },
      gallery: { type: Boolean, default: true },
      trips: { type: Boolean, default: true },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

userSchema.index({ nickname: 1 });
userSchema.methods.toSafeJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.tokenVersion;
  delete obj.__v;
  return obj;
};

export const User = mongoose.model('User', userSchema);
