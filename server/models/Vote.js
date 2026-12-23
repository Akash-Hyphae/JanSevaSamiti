import mongoose from 'mongoose';

const voteSchema = new mongoose.Schema(
  {
    poll: { type: mongoose.Schema.Types.ObjectId, ref: 'Poll', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    optionIndexes: {
      type: [Number],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'At least one option index is required.',
      },
    },
  },
  { timestamps: true }
);

// Guarantees one vote record per user per poll (changeable before deadline)
voteSchema.index({ poll: 1, user: 1 }, { unique: true });

export const Vote = mongoose.model('Vote', voteSchema);
