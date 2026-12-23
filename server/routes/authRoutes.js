import { Router } from 'express';
import { asyncHandler } from '../utils/response.js';
import { authLimiter, vaultUnlockLimiter } from '../middleware/rateLimiter.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { privateNoStore } from '../middleware/security.js';
import {
  changePassword,
  login,
  logout,
  logoutAll,
  me,
  refresh,
  unlockVault,
} from '../controllers/authController.js';

const router = Router();
router.use(privateNoStore);

router.post('/login', authLimiter, asyncHandler(login));
router.post('/refresh', asyncHandler(refresh));
router.post('/logout', asyncHandler(logout));
router.post('/logout-all', requireAuth, asyncHandler(logoutAll));
router.get('/me', requireAuth, asyncHandler(me));
router.post('/change-password', requireAuth, asyncHandler(changePassword));
router.post('/vault-unlock', requireAuth, requireAdmin, vaultUnlockLimiter, asyncHandler(unlockVault));

export default router;
