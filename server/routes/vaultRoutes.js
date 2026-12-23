import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import {
  requireAdmin,
  requireAuth,
  requirePasswordChanged,
  requireVaultUnlocked,
} from '../middleware/auth.js';
import { privateNoStore } from '../middleware/security.js';
import { uploadMultiple, validateUploadedFileContents } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import {
  createPrivateFolder,
  deletePrivateFolder,
  deletePrivateMedia,
  getPrivateFolderDetail,
  listPrivateFolders,
  updatePrivateFolder,
  updatePrivateMedia,
  uploadPrivateMedia,
} from '../controllers/vaultController.js';

const router = Router();
router.use(privateNoStore, requireAuth, requirePasswordChanged, requireAdmin, requireVaultUnlocked);

router.get('/folders', asyncHandler(listPrivateFolders));
router.get('/folders/:id', asyncHandler(getPrivateFolderDetail));
router.post('/folders', asyncHandler(createPrivateFolder));
router.patch('/folders/:id', asyncHandler(updatePrivateFolder));
router.delete('/folders/:id', asyncHandler(deletePrivateFolder));
router.post(
  '/folders/:id/media',
  uploadLimiter,
  uploadMultiple('files', 15, 25),
  validateUploadedFileContents,
  asyncHandler(uploadPrivateMedia)
);
router.patch('/media/:mediaId', asyncHandler(updatePrivateMedia));
router.delete('/media/:mediaId', asyncHandler(deletePrivateMedia));

export default router;
