import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { matchUserExecutionsService } from '../services/matchingService.js';
import Trade from '../models/Trade.js';
import LotMatch from '../models/LotMatch.js';
import { calculateExecutionCharges } from '../services/charges/chargesEngine.js';

const router = Router();

function calculateTradeCharges(segment, direction, qty, entryPaise, exitPaise, enteredAt, exitedAt) {
  const isLong = direction === 'LONG';
  const entrySide = isLong ? 'BUY' : 'SELL';
  const exitSide = isLong ? 'SELL' : 'BUY';
  const seg = ['CE', 'PE', 'FUT'].includes(segment) ? segment : 'CE';

  const buyCharges = calculateExecutionCharges({
    segment: seg,
    side: entrySide,
    quantity: qty,
    priceInPaise: entryPaise,
    executedAt: enteredAt || new Date(),
    includeBrokerage: true,
  });

  const sellCharges = calculateExecutionCharges({
    segment: seg,
    side: exitSide,
    quantity: qty,
    priceInPaise: exitPaise,
    executedAt: exitedAt || new Date(),
    includeBrokerage: true,
  });

  const breakdown = {
    brokeragePaise: buyCharges.brokeragePaise + sellCharges.brokeragePaise,
    sttPaise: buyCharges.sttPaise + sellCharges.sttPaise,
    exchangeTxnPaise: buyCharges.exchangeTxnPaise + sellCharges.exchangeTxnPaise,
    sebiPaise: buyCharges.sebiPaise + sellCharges.sebiPaise,
    stampDutyPaise: buyCharges.stampDutyPaise + sellCharges.stampDutyPaise,
    gstPaise: buyCharges.gstPaise + sellCharges.gstPaise,
  };

  const totalChargesPaise =
    breakdown.brokeragePaise +
    breakdown.sttPaise +
    breakdown.exchangeTxnPaise +
    breakdown.sebiPaise +
    breakdown.stampDutyPaise +
    breakdown.gstPaise;

  return { totalChargesPaise, breakdown };
}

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

// POST /api/trades - Create a new manual trade or pre-trade plan
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const {
      symbol,
      exchange = 'NFO',
      segment = 'CE',
      direction = 'LONG',
      quantity = 50,
      status = 'PLANNED',
      plannedEntryPrice,
      stopLossPrice,
      targetPrice,
      entryPrice,
      exitPrice,
      tradePlan = '',
      notes = '',
      strategyId = null,
      tags = [],
      enteredAt = new Date(),
      exitedAt = null,
    } = req.body;

    if (!symbol) {
      return res.status(400).json({ error: { message: 'Symbol is required' } });
    }

    const plannedEntryPaise = plannedEntryPrice ? Math.round(Number(plannedEntryPrice) * 100) : null;
    const stopLossPaise = stopLossPrice ? Math.round(Number(stopLossPrice) * 100) : null;
    const targetPaise = targetPrice ? Math.round(Number(targetPrice) * 100) : null;
    const avgEntryPaise = entryPrice ? Math.round(Number(entryPrice) * 100) : (plannedEntryPaise || 0);
    const avgExitPaise = exitPrice ? Math.round(Number(exitPrice) * 100) : null;

    const qty = Math.abs(parseInt(quantity, 10)) || 1;
    let grossPnlPaise = 0;
    let netPnlPaise = 0;
    let chargesPaise = 0;
    let chargesBreakdown = {
      brokeragePaise: 0,
      sttPaise: 0,
      exchangeTxnPaise: 0,
      sebiPaise: 0,
      stampDutyPaise: 0,
      gstPaise: 0,
    };

    if (status === 'CLOSED' && avgExitPaise !== null && avgEntryPaise !== null) {
      const pnlPerUnit = direction === 'LONG' ? (avgExitPaise - avgEntryPaise) : (avgEntryPaise - avgExitPaise);
      grossPnlPaise = pnlPerUnit * qty;
      const calc = calculateTradeCharges(segment, direction, qty, avgEntryPaise, avgExitPaise, enteredAt, exitedAt);
      chargesPaise = calc.totalChargesPaise;
      chargesBreakdown = calc.breakdown;
      netPnlPaise = grossPnlPaise - chargesPaise;
    }

    const randomSuffix = Math.random().toString(36).substring(2, 9);
    const tradeKey = `manual_${req.user.id}_${Date.now()}_${randomSuffix}`;

    const trade = await Trade.create({
      userId: req.user.id,
      tradeKey,
      status,
      symbol: symbol.trim().toUpperCase(),
      rawSymbol: symbol.trim().toUpperCase(),
      exchange,
      segment: ['EQ', 'FUT', 'CE', 'PE'].includes(segment.toUpperCase()) ? segment.toUpperCase() : 'CE',
      direction: direction.toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG',
      entryQty: qty,
      exitQty: status === 'CLOSED' ? qty : 0,
      openQty: status === 'CLOSED' ? 0 : qty,
      avgEntryPaise,
      avgExitPaise,
      grossPnlPaise,
      chargesPaise,
      chargesBreakdown,
      netPnlPaise,
      strategyId: strategyId || null,
      tags: Array.isArray(tags) ? tags : [],
      notes: notes || '',
      tradePlan: tradePlan || '',
      plannedEntryPaise,
      stopLossPaise,
      targetPaise,
      isManual: true,
      enteredAt: enteredAt ? new Date(enteredAt) : new Date(),
      exitedAt: exitedAt ? new Date(exitedAt) : (status === 'CLOSED' ? new Date() : null),
    });

    const populatedTrade = await Trade.findById(trade._id).populate('strategyId').lean();

    res.status(201).json({
      message: 'Trade logged successfully',
      trade: populatedTrade,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/trades/:id - Update notes, tags, strategy, plan, or log exit price
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const {
      notes,
      tags,
      strategyId,
      tradePlan,
      plannedEntryPaise,
      stopLossPaise,
      targetPaise,
      status,
      exitPrice,
      avgExitPaise: rawAvgExitPaise,
    } = req.body;

    const existingTrade = await Trade.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!existingTrade) {
      return res.status(404).json({ error: { message: 'Trade not found' } });
    }

    const updateData = {};

    if (notes !== undefined) updateData.notes = notes;
    if (tags !== undefined) updateData.tags = tags;
    if (strategyId !== undefined) updateData.strategyId = strategyId || null;
    if (tradePlan !== undefined) updateData.tradePlan = tradePlan;
    if (plannedEntryPaise !== undefined) updateData.plannedEntryPaise = plannedEntryPaise;
    if (stopLossPaise !== undefined) updateData.stopLossPaise = stopLossPaise;
    if (targetPaise !== undefined) updateData.targetPaise = targetPaise;
    if (status !== undefined) updateData.status = status;

    // Handle exiting / closing trade
    const exitVal = exitPrice !== undefined && exitPrice !== ''
      ? Math.round(Number(exitPrice) * 100)
      : (rawAvgExitPaise !== undefined ? rawAvgExitPaise : null);

    if (exitVal !== null && !isNaN(exitVal)) {
      updateData.avgExitPaise = exitVal;
      updateData.status = 'CLOSED';
      updateData.exitedAt = new Date();
      updateData.exitQty = existingTrade.entryQty || 1;
      updateData.openQty = 0;

      const entryVal = existingTrade.avgEntryPaise || existingTrade.plannedEntryPaise || 0;
      const qty = existingTrade.entryQty || 1;
      const isLong = existingTrade.direction === 'LONG';
      const pnlPerUnit = isLong ? (exitVal - entryVal) : (entryVal - exitVal);
      const grossPnlPaise = pnlPerUnit * qty;

      const calc = calculateTradeCharges(
        existingTrade.segment,
        existingTrade.direction,
        qty,
        entryVal,
        exitVal,
        existingTrade.enteredAt,
        new Date(),
      );

      updateData.grossPnlPaise = grossPnlPaise;
      updateData.chargesPaise = calc.totalChargesPaise;
      updateData.chargesBreakdown = calc.breakdown;
      updateData.netPnlPaise = grossPnlPaise - calc.totalChargesPaise;
    }

    const trade = await Trade.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updateData },
      { new: true },
    )
      .populate('strategyId')
      .lean();

    res.status(200).json({
      message: 'Trade updated successfully',
      trade,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/trades/:id - Delete a trade
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const trade = await Trade.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!trade) {
      return res.status(404).json({ error: { message: 'Trade not found' } });
    }

    // Clean up any associated lot matches
    await LotMatch.deleteMany({ tradeId: trade._id });

    res.status(200).json({
      message: 'Trade deleted successfully',
      deletedTradeId: req.params.id,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
