import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { getUserAnalyticsService } from '../services/analyticsService.js';

const router = Router();

// GET /api/analytics - Get full performance & behavioral metrics
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await getUserAnalyticsService(req.user.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
