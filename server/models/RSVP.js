import mongoose from 'mongoose';

const rsvpSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['going', 'maybe', 'not_going'],
      required: true,
    },
    note: { type: String, default: '', maxlength: 160 },
  },
  { timestamps: true }
);

rsvpSchema.index({ event: 1, user: 1 }, { unique: true });

export const RSVP = mongoose.model('RSVP', rsvpSchema);
