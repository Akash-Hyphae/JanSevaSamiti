import mongoose from 'mongoose';

const pollSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 240 },
    options: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 12,
        message: 'A poll must have between 2 and 12 options.',
      },
    },
    allowMultiple: { type: Boolean, default: false },
    isAnonymous: { type: Boolean, default: false },
    deadline: { type: Date, default: null },
    closed: { type: Boolean, default: false },
    pinned: { type: Boolean, default: false, index: true },
    visibility: { type: String, enum: ['members', 'admins'], default: 'members', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    linkedPost: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
  },
  { timestamps: true }
);

pollSchema.index({ visibility: 1, pinned: -1, createdAt: -1 });

export const Poll = mongoose.model('Poll', pollSchema);
