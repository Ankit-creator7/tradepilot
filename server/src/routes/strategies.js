import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import Strategy from '../models/Strategy.js';

const router = Router();

// GET /api/strategies - List user strategies
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const strategies = await Strategy.find({ userId: req.user.id })
      .sort({ name: 1 })
      .lean();
    res.status(200).json({ strategies });
  } catch (err) {
    next(err);
  }
});

// POST /api/strategies - Create a strategy
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { name, description, color } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: { message: 'Strategy name is required' } });
    }

    const strategy = await Strategy.create({
      userId: req.user.id,
      name: name.trim(),
      description: description?.trim() || '',
      color: color || '#10b981',
    });

    res.status(201).json({ strategy });
  } catch (err) {
    next(err);
  }
});

export default router;
