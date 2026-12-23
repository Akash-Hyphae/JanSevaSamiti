import { Event } from '../models/Event.js';
import { RSVP } from '../models/RSVP.js';
import { User } from '../models/User.js';
import { computeRsvpSummary, isEventDeadlinePassed } from '../utils/pollLogic.js';
import { isAdminOrAbove } from '../utils/permissions.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { emitByVisibility } from '../services/notificationService.js';

export async function listEvents(req, res) {
  const isAdmin = isAdminOrAbove(req.user);
  const filter = isAdmin ? {} : { visibility: 'members' };
  const [events, allMembers] = await Promise.all([
    Event.find(filter)
      .populate('organizer', 'fullName nickname avatarUrl accentColor')
      .sort({ date: 1 })
      .lean(),
    User.find({ suspended: false }).select('fullName nickname avatarUrl accentColor').lean(),
  ]);

  const rsvps = await RSVP.find({ event: { $in: events.map((e) => e._id) } })
    .populate('user', 'fullName nickname avatarUrl accentColor')
    .lean();

  const map = new Map();
  for (const r of rsvps) {
    const k = String(r.event);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }

  return sendSuccess(
    res,
    events.map((ev) => {
      const evRsvps = map.get(String(ev._id)) || [];
      return {
        ...ev,
        rsvpSummary: computeRsvpSummary(evRsvps, allMembers),
        myRsvp: evRsvps.find((r) => String(r.user?._id || r.user) === String(req.user._id))?.status || null,
      };
    })
  );
}

export async function respondToEvent(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid event ID.', 400, 'INVALID_ID');
  const event = await Event.findById(req.params.id).lean();
  if (!event) return sendError(res, 'Event not found.', 404, 'NOT_FOUND');
  if (event.visibility === 'admins' && !isAdminOrAbove(req.user)) {
    return sendError(res, 'Forbidden.', 403, 'FORBIDDEN');
  }
  if (isEventDeadlinePassed(event)) {
    return sendError(res, 'RSVP deadline has passed.', 400, 'DEADLINE_PASSED');
  }

  const status = req.body?.status;
  if (!['going', 'maybe', 'not_going'].includes(status)) {
    return sendError(res, 'Status must be going, maybe, or not_going.', 400, 'VALIDATION_ERROR');
  }

  await RSVP.findOneAndUpdate(
    { event: event._id, user: req.user._id },
    { $set: { status, note: sanitizeString(req.body?.note, 160) } },
    { upsert: true, new: true }
  );

  const [rsvps, allMembers] = await Promise.all([
    RSVP.find({ event: event._id }).populate('user', 'fullName nickname avatarUrl accentColor').lean(),
    User.find({ suspended: false }).select('fullName nickname avatarUrl accentColor').lean(),
  ]);

  const rsvpSummary = computeRsvpSummary(rsvps, allMembers);
  emitByVisibility(event.visibility, 'event:rsvp:updated', { eventId: event._id, rsvpSummary });
  return sendSuccess(res, { eventId: event._id, rsvpSummary, myRsvp: status }, 'RSVP updated.');
}
