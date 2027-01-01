import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import MultiLegGroup from '../models/MultiLegGroup.js';
import {
  syncUserMultiLegGroupsService,
  getUserMultiLegGroupsService,
} from '../services/multiLegService.js';

const router = Router();

// GET /api/multi-leg - List detected multi-leg strategies and performance summary
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await getUserMultiLegGroupsService(req.user.id);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

// POST /api/multi-leg/detect - Re-scan user trades for multi-leg option combinations
router.post('/detect', requireAuth, async (req, res, next) => {
  try {
    const syncResult = await syncUserMultiLegGroupsService(req.user.id);
    const summary = await getUserMultiLegGroupsService(req.user.id);
    res.status(200).json({
      message: `Detected ${syncResult.detectedCount} multi-leg option strategies.`,
      detectedCount: syncResult.detectedCount,
      ...summary,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/multi-leg/:id - Update journal notes on a multi-leg strategy group
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const { notes } = req.body ?? {};
    const updated = await MultiLegGroup.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: { notes: typeof notes === 'string' ? notes.slice(0, 5000) : '' } },
      { new: true },
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: { message: 'Multi-leg strategy group not found' } });
    }

    res.status(200).json({ group: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
