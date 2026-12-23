import mongoose from 'mongoose';

const homeMemorySchema = new mongoose.Schema(
  {
    media: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', required: true },
    caption: { type: String, required: true, trim: true, maxlength: 220 },
    note: { type: String, default: '', maxlength: 120 },
    sticker: { type: String, default: '' },
    tapeColor: { type: String, default: '#CCFF00' },
    rotation: { type: Number, default: 0, min: -18, max: 18 },
    order: { type: Number, default: 0, index: true },
    published: { type: Boolean, default: true, index: true },
    visibility: { type: String, enum: ['members', 'admins'], default: 'members' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

homeMemorySchema.index({ published: 1, order: 1, createdAt: -1 });

export const HomeMemory = mongoose.model('HomeMemory', homeMemorySchema);
