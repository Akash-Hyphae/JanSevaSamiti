import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    type: {
      type: String,
      enum: [
        'post',
        'announcement',
        'poll',
        'event',
        'reply',
        'mention',
        'reaction',
        'gallery',
        'trip',
        'pinned_message',
        'system',
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, default: '', maxlength: 300 },
    link: { type: String, default: '' },
    visibility: { type: String, enum: ['members', 'admins'], default: 'members' },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
