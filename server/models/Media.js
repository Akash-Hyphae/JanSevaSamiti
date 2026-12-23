import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ['home', 'gallery', 'trip', 'vault', 'post', 'chat', 'profile'],
      required: true,
      index: true,
    },
    visibility: {
      type: String,
      enum: ['members', 'admins'],
      default: 'members',
      index: true,
    },
    isPrivateAsset: {
      type: Boolean,
      default: false,
      index: true,
    },
    folderId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    resourceType: {
      type: String,
      enum: ['image', 'video', 'audio', 'raw'],
      required: true,
    },
    mimeType: { type: String, required: true },
    originalName: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    duration: { type: Number, default: 0 },
    cloudinaryPublicId: { type: String, required: true, index: true },
    cloudinaryType: { type: String, enum: ['upload', 'authenticated', 'private'], default: 'upload' },
    url: { type: String, default: '' },
    thumbnailUrl: { type: String, default: '' },
    caption: { type: String, default: '', maxlength: 300 },
    order: { type: Number, default: 0 },
    allowDownload: { type: Boolean, default: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

mediaSchema.index({ scope: 1, folderId: 1, order: 1, createdAt: -1 });
mediaSchema.index({ visibility: 1, scope: 1 });

export const Media = mongoose.model('Media', mediaSchema);
