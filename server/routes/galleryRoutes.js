import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { requireAdmin, requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { uploadMultiple, uploadSingle, validateUploadedFileContents } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import {
  createFolder,
  deleteFolder,
  deleteGalleryMedia,
  getFolderDetail,
  listFolders,
  reorderGalleryMedia,
  updateFolder,
  updateGalleryMedia,
  uploadFolderMedia,
} from '../controllers/galleryController.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

router.get('/folders', asyncHandler(listFolders));
router.get('/folders/:id', asyncHandler(getFolderDetail));
router.post(
  '/folders',
  requireAdmin,
  uploadSingle('cover', 15),
  validateUploadedFileContents,
  asyncHandler(createFolder)
);
router.patch(
  '/folders/:id',
  requireAdmin,
  uploadSingle('cover', 15),
  validateUploadedFileContents,
  asyncHandler(updateFolder)
);
router.delete('/folders/:id', requireAdmin, asyncHandler(deleteFolder));
router.post(
  '/folders/:id/media',
  requireAdmin,
  uploadLimiter,
  uploadMultiple('files', 15, 25),
  validateUploadedFileContents,
  asyncHandler(uploadFolderMedia)
);
router.patch('/media/reorder', requireAdmin, asyncHandler(reorderGalleryMedia));
router.patch('/media/:mediaId', requireAdmin, asyncHandler(updateGalleryMedia));
router.delete('/media/:mediaId', requireAdmin, asyncHandler(deleteGalleryMedia));

export default router;
