import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { requireAdmin, requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { uploadSingle, validateUploadedFileContents } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import {
  createHomeMemory,
  deleteHomeMemory,
  listAllMemoriesAdmin,
  listPublishedMemories,
  reorderHomeMemories,
  updateHomeMemory,
} from '../controllers/homeController.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

router.get('/', asyncHandler(listPublishedMemories));
router.get('/admin/all', requireAdmin, asyncHandler(listAllMemoriesAdmin));
router.post(
  '/',
  requireAdmin,
  uploadLimiter,
  uploadSingle('file', 15),
  validateUploadedFileContents,
  asyncHandler(createHomeMemory)
);
router.patch('/reorder', requireAdmin, asyncHandler(reorderHomeMemories));
router.patch(
  '/:id',
  requireAdmin,
  uploadSingle('file', 15),
  validateUploadedFileContents,
  asyncHandler(updateHomeMemory)
);
router.delete('/:id', requireAdmin, asyncHandler(deleteHomeMemory));

export default router;
