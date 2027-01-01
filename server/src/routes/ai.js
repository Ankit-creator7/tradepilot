import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  generatePostMortemReview,
  queryTradeDatabase,
} from '../services/aiService.js';
import { getBehavioralMetricsTool } from '../services/aiTools.js';

const router = Router();
const VALID_REVIEW_PERIODS = new Set(['weekly', 'monthly', 'all']);
const MAX_QUERY_LENGTH = 500;

/**
 * POST /api/ai/review
 * Generates an institutional post-mortem performance audit
 * Body: { period: 'weekly' | 'monthly' | 'all' }
 */
router.post('/review', requireAuth, async (req, res, next) => {
  try {
    const rawPeriod = (req.body ?? {}).period ?? 'weekly';
    const period = typeof rawPeriod === 'string' ? rawPeriod.trim().toLowerCase() : '';
    if (!VALID_REVIEW_PERIODS.has(period)) {
      return res.status(400).json({
        error: { message: 'Period must be one of: weekly, monthly, all' },
      });
    }
    const review = await generatePostMortemReview(req.user.id, period);
    res.status(200).json(review);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/query
 * Natural language chat query grounded in the user's trade database
 * Body: { query: string }
 */
router.post('/query', requireAuth, async (req, res, next) => {
  try {
    const rawPrompt = (req.body ?? {}).query;
    const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({
        error: { message: 'Query prompt must be a non-empty string' },
      });
    }
    if (prompt.length > MAX_QUERY_LENGTH) {
      return res.status(400).json({
        error: { message: `Query prompt must be ${MAX_QUERY_LENGTH} characters or fewer` },
      });
    }
    const response = await queryTradeDatabase(req.user.id, prompt);
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/behavioral
 * Direct access to behavioral discipline metrics and revenge trading flags
 */
router.get('/behavioral', requireAuth, async (req, res, next) => {
  try {
    const metrics = await getBehavioralMetricsTool(req.user.id);
    res.status(200).json(metrics);
  } catch (err) {
    next(err);
  }
});

export default router;
