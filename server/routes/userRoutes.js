import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { requireAuth, requirePasswordChanged } from '../middleware/auth.js';
import { uploadSingle, validateUploadedFileContents } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import {
  getMemberById,
  listMembers,
  updateMyProfile,
  uploadProfileImage,
} from '../controllers/userController.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged);

router.get('/', asyncHandler(listMembers));
router.get('/:id', asyncHandler(getMemberById));
router.patch('/me', asyncHandler(updateMyProfile));
router.post(
  '/me/:kind',
  uploadLimiter,
  uploadSingle('file', 10),
  validateUploadedFileContents,
  asyncHandler(uploadProfileImage)
);

export default router;
