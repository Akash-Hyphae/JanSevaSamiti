import mongoose from 'mongoose';

const galleryFolderSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 500 },
    coverMedia: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', default: null },
    coverUrl: { type: String, default: '' },
    allowDownloads: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

galleryFolderSchema.index({ order: 1, createdAt: -1 });
galleryFolderSchema.index({ title: 'text', description: 'text' });

export const GalleryFolder = mongoose.model('GalleryFolder', galleryFolderSchema);
