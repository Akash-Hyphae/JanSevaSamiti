import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: ['post', 'comment', 'message'],
      required: true,
      index: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, required: true, maxlength: 16 },
  },
  { timestamps: true }
);

reactionSchema.index({ targetType: 1, targetId: 1, user: 1, emoji: 1 }, { unique: true });

export const Reaction = mongoose.model('Reaction', reactionSchema);
