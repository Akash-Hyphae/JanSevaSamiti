import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'general',
        'announcement',
        'event',
        'trip',
        'news',
        'meme',
        'photo',
        'video',
        'poll',
        'thought',
      ],
      default: 'general',
      index: true,
    },
    visibility: {
      type: String,
      enum: ['members', 'admins'],
      default: 'members',
      index: true,
    },
    title: { type: String, default: '', trim: true, maxlength: 140 },
    content: { type: String, default: '', maxlength: 5000 },
    media: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Media' }],
    linkedPoll: { type: mongoose.Schema.Types.ObjectId, ref: 'Poll', default: null },
    linkedEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
    pinned: { type: Boolean, default: false, index: true },
    approved: { type: Boolean, default: true, index: true },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

postSchema.index({ visibility: 1, pinned: -1, createdAt: -1 });
postSchema.index({ title: 'text', content: 'text' });

export const Post = mongoose.model('Post', postSchema);
