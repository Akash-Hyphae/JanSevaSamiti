import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    category: {
      type: String,
      enum: ['meetup', 'birthday', 'dinner', 'trip', 'gaming', 'reunion', 'random'],
      default: 'meetup',
    },
    date: { type: Date, required: true },
    time: { type: String, default: '', maxlength: 32 },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 1500 },
    estimatedBudget: { type: String, default: '', maxlength: 80 },
    coverMedia: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', default: null },
    rsvpDeadline: { type: Date, default: null },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    visibility: { type: String, enum: ['members', 'admins'], default: 'members', index: true },
    linkedPost: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
  },
  { timestamps: true }
);

eventSchema.index({ visibility: 1, date: 1 });

export const Event = mongoose.model('Event', eventSchema);
