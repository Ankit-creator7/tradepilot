import { Router } from 'express';
import { register, login, logout, getMe, loginDemo } from '../controllers/authController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
});

router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/demo', authRateLimiter, loginDemo);
router.post('/logout', logout);
router.get('/me', requireAuth, getMe);

export default router;
