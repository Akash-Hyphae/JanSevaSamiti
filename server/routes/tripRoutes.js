import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { requireAdmin, requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { uploadMultiple, uploadSingle, validateUploadedFileContents } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import {
  createTrip,
  deleteTrip,
  deleteTripMedia,
  getTripDetail,
  listTrips,
  reorderTripMedia,
  updateTrip,
  uploadTripMedia,
} from '../controllers/tripController.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

router.get('/', asyncHandler(listTrips));
router.get('/:id', asyncHandler(getTripDetail));
router.post(
  '/',
  requireAdmin,
  uploadSingle('cover', 15),
  validateUploadedFileContents,
  asyncHandler(createTrip)
);
router.patch(
  '/:id',
  requireAdmin,
  uploadSingle('cover', 15),
  validateUploadedFileContents,
  asyncHandler(updateTrip)
);
router.delete('/:id', requireAdmin, asyncHandler(deleteTrip));
router.post(
  '/:id/media',
  requireAdmin,
  uploadLimiter,
  uploadMultiple('files', 15, 25),
  validateUploadedFileContents,
  asyncHandler(uploadTripMedia)
);
router.patch('/media/reorder', requireAdmin, asyncHandler(reorderTripMedia));
router.delete('/media/:mediaId', requireAdmin, asyncHandler(deleteTripMedia));

export default router;
