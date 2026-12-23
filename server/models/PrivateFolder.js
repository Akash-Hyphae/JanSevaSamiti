import mongoose from 'mongoose';

const privateFolderSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 600 },
    classificationLevel: {
      type: String,
      enum: ['CONFIDENTIAL', 'TOP SECRET', 'EYES ONLY'],
      default: 'TOP SECRET',
    },
    coverMedia: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', default: null },
    order: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

privateFolderSchema.index({ order: 1, createdAt: -1 });

export const PrivateFolder = mongoose.model('PrivateFolder', privateFolderSchema);
