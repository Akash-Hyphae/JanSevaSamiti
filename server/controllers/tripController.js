import { Trip } from '../models/Trip.js';
import { Media } from '../models/Media.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidObjectId, sanitizeString } from '../utils/validators.js';
import { deleteFromCloudinary, uploadBufferToCloudinary } from '../services/cloudinaryService.js';
import { logActivity } from '../services/activityLogService.js';
import { createNotifications } from '../services/notificationService.js';

export async function listTrips(_req, res) {
  const trips = await Trip.find({})
    .populate('coverMedia')
    .sort({ startDate: -1, createdAt: -1 })
    .lean();

  const counts = await Media.aggregate([
    { $match: { scope: 'trip', visibility: 'members' } },
    { $group: { _id: '$folderId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return sendSuccess(
    res,
    trips.map((t) => ({
      ...t,
      mediaCount: countMap.get(String(t._id)) || 0,
      thumbnailUrl: t.coverUrl || t.coverMedia?.thumbnailUrl || t.coverMedia?.url || '',
    }))
  );
}

export async function getTripDetail(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid trip ID.', 400, 'INVALID_ID');
  const trip = await Trip.findById(req.params.id).populate('coverMedia').lean();
  if (!trip) return sendError(res, 'Trip not found.', 404, 'NOT_FOUND');

  const media = await Media.find({ scope: 'trip', folderId: trip._id, visibility: 'members' })
    .populate('uploadedBy', 'fullName nickname accentColor')
    .sort({ order: 1, createdAt: -1 })
    .lean();
  return sendSuccess(res, { trip, media });
}

export async function createTrip(req, res) {
  const name = sanitizeString(req.body?.name, 100);
  const destination = sanitizeString(req.body?.destination, 120);
  if (!name || !destination) {
    return sendError(res, 'Trip name and destination are required.', 400, 'VALIDATION_ERROR');
  }

  let coverUrl = '';
  if (req.file && req.file.mimetype.startsWith('image/')) {
    const uploaded = await uploadBufferToCloudinary(req.file, { scope: 'trip', isPrivate: false });
    coverUrl = uploaded.thumbnailUrl || uploaded.url;
  }

  const trip = await Trip.create({
    name,
    destination,
    description: sanitizeString(req.body?.description, 800),
    startDate: req.body?.startDate ? new Date(req.body.startDate) : null,
    endDate: req.body?.endDate ? new Date(req.body.endDate) : null,
    stampText: sanitizeString(req.body?.stampText, 32) || destination.toUpperCase().slice(0, 18),
    coverUrl,
    allowDownloads: req.body?.allowDownloads !== 'false' && req.body?.allowDownloads !== false,
    createdBy: req.user._id,
  });

  await logActivity({
    req,
    actor: req.user,
    action: 'TRIP_CREATED',
    resourceType: 'Trip',
    resourceId: trip._id,
    summary: `Created trip "${name}" (${destination}).`,
  });

  await createNotifications({
    excludeUserId: req.user._id,
    actor: req.user,
    type: 'trip',
    title: `New Trip Album: ${name}`,
    body: `${req.user.nickname} added the ${destination} side quest.`,
    link: `/trips/${trip._id}`,
    visibility: 'members',
  });

  return sendSuccess(res, trip, 'Trip album created.', 201);
}

export async function updateTrip(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid trip ID.', 400, 'INVALID_ID');
  const trip = await Trip.findById(req.params.id);
  if (!trip) return sendError(res, 'Trip not found.', 404, 'NOT_FOUND');

  if (req.body?.name !== undefined) trip.name = sanitizeString(req.body.name, 100) || trip.name;
  if (req.body?.destination !== undefined) trip.destination = sanitizeString(req.body.destination, 120) || trip.destination;
  if (req.body?.description !== undefined) trip.description = sanitizeString(req.body.description, 800);
  if (req.body?.stampText !== undefined) trip.stampText = sanitizeString(req.body.stampText, 32);
  if (req.body?.startDate !== undefined) trip.startDate = req.body.startDate ? new Date(req.body.startDate) : null;
  if (req.body?.endDate !== undefined) trip.endDate = req.body.endDate ? new Date(req.body.endDate) : null;
  if (req.body?.allowDownloads !== undefined) {
    trip.allowDownloads = req.body.allowDownloads === true || req.body.allowDownloads === 'true';
  }
  if (req.body?.coverMedia && isValidObjectId(req.body.coverMedia)) {
    const m = await Media.findOne({ _id: req.body.coverMedia, scope: 'trip', folderId: trip._id });
    if (m) {
      trip.coverMedia = m._id;
      trip.coverUrl = m.thumbnailUrl || m.url;
    }
  }
  if (req.file && req.file.mimetype.startsWith('image/')) {
    const uploaded = await uploadBufferToCloudinary(req.file, { scope: 'trip', isPrivate: false });
    trip.coverUrl = uploaded.thumbnailUrl || uploaded.url;
  }
  await trip.save();
  return sendSuccess(res, trip, 'Trip updated.');
}

export async function deleteTrip(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid trip ID.', 400, 'INVALID_ID');
  const trip = await Trip.findById(req.params.id);
  if (!trip) return sendError(res, 'Trip not found.', 404, 'NOT_FOUND');

  const items = await Media.find({ scope: 'trip', folderId: trip._id });
  for (const item of items) {
    await deleteFromCloudinary(item);
  }
  await Media.deleteMany({ scope: 'trip', folderId: trip._id });
  await Trip.findByIdAndDelete(trip._id);

  await logActivity({
    req,
    actor: req.user,
    action: 'TRIP_DELETED',
    resourceType: 'Trip',
    resourceId: trip._id,
    summary: `Deleted trip "${trip.name}" and ${items.length} media files.`,
  });
  return sendSuccess(res, null, 'Trip deleted.');
}

export async function uploadTripMedia(req, res) {
  if (!isValidObjectId(req.params.id)) return sendError(res, 'Invalid trip ID.', 400, 'INVALID_ID');
  const trip = await Trip.findById(req.params.id);
  if (!trip) return sendError(res, 'Trip not found.', 404, 'NOT_FOUND');

  const files = Array.isArray(req.files) ? req.files : [];
  if (!files.length) return sendError(res, 'No files provided.', 400, 'NO_FILE');

  const caption = sanitizeString(req.body?.caption, 300);
  const created = [];
  for (const file of files) {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) continue;
    const uploaded = await uploadBufferToCloudinary(file, { scope: 'trip', isPrivate: false });
    const media = await Media.create({
      scope: 'trip',
      visibility: 'members',
      isPrivateAsset: false,
      folderId: trip._id,
      mimeType: file.mimetype,
      originalName: file.originalname,
      ...uploaded,
      caption,
      allowDownload: trip.allowDownloads,
      uploadedBy: req.user._id,
    });
    created.push(media);
  }

  if (created.length && !trip.coverMedia && !trip.coverUrl) {
    const first = created.find((m) => m.resourceType === 'image') || created[0];
    trip.coverMedia = first._id;
    trip.coverUrl = first.thumbnailUrl || first.url;
    await trip.save();
  }

  await logActivity({
    req,
    actor: req.user,
    action: 'TRIP_MEDIA_UPLOADED',
    resourceType: 'Trip',
    resourceId: trip._id,
    summary: `Uploaded ${created.length} file(s) to trip "${trip.name}".`,
  });
  return sendSuccess(res, created, 'Memory Saved Forever.', 201);
}

export async function deleteTripMedia(req, res) {
  if (!isValidObjectId(req.params.mediaId)) return sendError(res, 'Invalid media ID.', 400, 'INVALID_ID');
  const media = await Media.findOne({ _id: req.params.mediaId, scope: 'trip' });
  if (!media) return sendError(res, 'Media not found.', 404, 'NOT_FOUND');

  await deleteFromCloudinary(media);
  await Media.findByIdAndDelete(media._id);
  return sendSuccess(res, null, 'Trip media deleted.');
}

export async function reorderTripMedia(req, res) {
  const orderedIds = req.body?.orderedIds;
  if (!Array.isArray(orderedIds)) return sendError(res, 'orderedIds required.', 400, 'VALIDATION_ERROR');
  const ops = orderedIds
    .filter((id) => isValidObjectId(id))
    .map((id, idx) => ({
      updateOne: { filter: { _id: id, scope: 'trip' }, update: { $set: { order: idx } } },
    }));
  if (ops.length) await Media.bulkWrite(ops);
  return sendSuccess(res, null, 'Trip media reordered.');
}
