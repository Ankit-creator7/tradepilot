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
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: { message: 'Strategy name is required' } });
    }

    const cleanName = name.trim();
    if (cleanName.length > 100) {
      return res.status(400).json({ error: { message: 'Strategy name must be 100 characters or fewer' } });
    }

    const existing = await Strategy.findOne({
      userId: req.user.id,
      name: cleanName,
    })
      .select('_id')
      .lean();
    if (existing) {
      return res.status(409).json({ error: { message: 'A strategy with this name already exists' } });
    }

    const safeColor =
      typeof color === 'string' && /^#[0-9a-f]{3,8}$/i.test(color.trim())
        ? color.trim()
        : '#10b981';

    const strategy = await Strategy.create({
      userId: req.user.id,
      name: cleanName,
      description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
      color: safeColor,
    });

    res.status(201).json({ strategy });
  } catch (err) {
    next(err);
  }
});

export default router;
