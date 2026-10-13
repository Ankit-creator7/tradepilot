import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { matchUserExecutionsService } from '../services/matchingService.js';
import Trade from '../models/Trade.js';
import LotMatch from '../models/LotMatch.js';

const router = Router();

// POST /api/trades/match - Run position-walk matching on all user fills
router.post('/match', requireAuth, async (req, res, next) => {
  try {
    const result = await matchUserExecutionsService(req.user.id);
    res.status(200).json({
      message: `Matching complete: ${result.tradesCreated} trades created, ${result.tradesUpdated} updated, ${result.lotMatchesCreated} lot matches generated.`,
      result,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/trades - List matched trades with filters
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { status, symbol, limit = 50 } = req.query;
    const query = { userId: req.user.id };

    if (status) query.status = status;
    if (symbol) query.symbol = symbol.toUpperCase();

    const trades = await Trade.find(query)
      .sort({ enteredAt: -1 })
      .limit(Math.min(parseInt(limit, 10), 200))
      .lean();

    const count = await Trade.countDocuments(query);

    // Calculate aggregated metrics
    const closedTrades = trades.filter((t) => t.status === 'CLOSED');
    const totalGrossPnl = closedTrades.reduce((sum, t) => sum + (t.grossPnlPaise || 0), 0);
    const totalCharges = closedTrades.reduce((sum, t) => sum + (t.chargesPaise || 0), 0);
    const totalNetPnl = totalGrossPnl - totalCharges;

    res.status(200).json({
      totalCount: count,
      returnedCount: trades.length,
      metrics: {
        totalGrossPnlPaise: totalGrossPnl,
        totalChargesPaise: totalCharges,
        totalNetPnlPaise: totalNetPnl,
        winCount: closedTrades.filter((t) => t.netPnlPaise > 0).length,
        lossCount: closedTrades.filter((t) => t.netPnlPaise < 0).length,
      },
      trades,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/trades/:id - Get trade details with its lot matches and executions
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const trade = await Trade.findOne({
      _id: req.params.id,
      userId: req.user.id,
    })
      .populate('entryExecutions')
      .populate('exitExecutions')
      .populate('strategyId')
      .lean();

    if (!trade) {
      return res.status(404).json({ error: { message: 'Trade not found' } });
    }

    const lotMatches = await LotMatch.find({ tradeId: trade._id }).lean();

    res.status(200).json({
      trade,
      lotMatches,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/trades/:id - Update notes, tags, or strategy on a trade
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const { notes, tags, strategyId } = req.body;
    const updateData = {};

    if (notes !== undefined) updateData.notes = notes;
    if (tags !== undefined) updateData.tags = tags;
    if (strategyId !== undefined) updateData.strategyId = strategyId || null;

    const trade = await Trade.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updateData },
      { new: true },
    )
      .populate('strategyId')
      .lean();

    if (!trade) {
      return res.status(404).json({ error: { message: 'Trade not found' } });
    }

    res.status(200).json({
      message: 'Trade updated successfully',
      trade,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
