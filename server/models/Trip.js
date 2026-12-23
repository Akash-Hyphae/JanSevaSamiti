import mongoose from 'mongoose';

const tripSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    destination: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 800 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    coverMedia: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', default: null },
    coverUrl: { type: String, default: '' },
    stampText: { type: String, default: '', maxlength: 32 },
    allowDownloads: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

tripSchema.index({ startDate: -1, createdAt: -1 });
tripSchema.index({ name: 'text', destination: 'text', description: 'text' });

export const Trip = mongoose.model('Trip', tripSchema);
