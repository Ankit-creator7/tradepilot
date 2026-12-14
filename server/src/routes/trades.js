import crypto from 'crypto';
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { matchUserExecutionsService } from '../services/matchingService.js';
import { syncUserMultiLegGroupsService } from '../services/multiLegService.js';
import Trade from '../models/Trade.js';
import Strategy from '../models/Strategy.js';
import LotMatch from '../models/LotMatch.js';
import MultiLegGroup from '../models/MultiLegGroup.js';
import { calculateExecutionCharges } from '../services/charges/chargesEngine.js';
import { matchesTradeFilters, parseTradeFilterParams } from '../services/tradeFilterService.js';
import { roundHalfAwayFromZero } from '../services/utils/rounding.js';

const router = Router();
const VALID_TRADE_STATUSES = new Set(['PLANNED', 'OPEN', 'CLOSED']);

function parseNonNegativeRupeesToPaise(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    const err = new Error(`${fieldName} must be a valid non-negative number`);
    err.statusCode = 400;
    throw err;
  }
  return roundHalfAwayFromZero(num * 100);
}

function parseNonNegativePaise(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    const err = new Error(`${fieldName} must be a valid non-negative integer`);
    err.statusCode = 400;
    throw err;
  }
  return Math.round(num);
}

function sanitizeTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  return rawTags
    .filter((t) => typeof t === 'string')
    .map((t) => t.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 20);
}

async function resolveOwnedStrategyId(strategyId, userId) {
  if (strategyId === undefined || strategyId === null || strategyId === '') {
    return null;
  }
  if (typeof strategyId !== 'string' || !/^[a-f\d]{24}$/i.test(strategyId)) {
    const err = new Error('Invalid strategyId');
    err.statusCode = 400;
    throw err;
  }
  const strategy = await Strategy.findOne({ _id: strategyId, userId }).select('_id').lean();
  if (!strategy) {
    const err = new Error('Selected strategy was not found');
    err.statusCode = 400;
    throw err;
  }
  return strategy._id;
}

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
    const multiLegResult = await syncUserMultiLegGroupsService(req.user.id);
    res.status(200).json({
      message: `Matching complete: ${result.tradesCreated} trades created, ${result.tradesUpdated} updated, ${result.lotMatchesCreated} lot matches generated, ${multiLegResult.detectedCount} multi-leg groups detected.`,
      result: { ...result, multiLegDetectedCount: multiLegResult.detectedCount },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/trades - List matched trades with filters (date range, symbols, side, profit, hold time, qty, strategy, tags, notes)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { limit = 200 } = req.query;
    const parsedFilters = parseTradeFilterParams(req.query);

    const allUserTrades = await Trade.find({ userId: req.user.id })
      .populate('strategyId')
      .sort({ enteredAt: -1 })
      .lean();

    const matchedTrades = allUserTrades.filter((t) => matchesTradeFilters(t, parsedFilters));
    const count = matchedTrades.length;
    const parsedLimit = parseInt(limit, 10);
    const safeLimit = Math.max(1, Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 200, 500));
    const trades = matchedTrades.slice(0, safeLimit);

    // Attach multi-leg group badge info if trade is part of a detected strategy
    const multiLegGroups = await MultiLegGroup.find(
      { userId: req.user.id },
      { strategyType: 1, strategyLabel: 1, tradeIds: 1 },
    ).lean();
    const tradeGroupMap = new Map();
    for (const g of multiLegGroups) {
      for (const tid of g.tradeIds || []) {
        tradeGroupMap.set(tid.toString(), {
          groupId: g._id,
          strategyType: g.strategyType,
          strategyLabel: g.strategyLabel,
        });
      }
    }
    const enrichedTrades = trades.map((t) => ({
      ...t,
      multiLegGroup: tradeGroupMap.get(t._id.toString()) || null,
    }));

    // Calculate aggregated metrics
    const closedTrades = trades.filter((t) => t.status === 'CLOSED');
    const totalGrossPnl = closedTrades.reduce((sum, t) => sum + (t.grossPnlPaise || 0), 0);
    const totalCharges = closedTrades.reduce((sum, t) => sum + (t.chargesPaise || 0), 0);
    const totalNetPnl = totalGrossPnl - totalCharges;

    res.status(200).json({
      totalCount: count,
      returnedCount: enrichedTrades.length,
      metrics: {
        totalGrossPnlPaise: totalGrossPnl,
        totalChargesPaise: totalCharges,
        totalNetPnlPaise: totalNetPnl,
        winCount: closedTrades.filter((t) => t.netPnlPaise > 0).length,
        lossCount: closedTrades.filter((t) => t.netPnlPaise < 0).length,
      },
      trades: enrichedTrades,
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
      rawSymbol,
      exchange = 'NFO',
      segment = 'CE',
      strike,
      strikePaise: rawStrikePaise,
      expiry = null,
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

    if (typeof symbol !== 'string' || !symbol.trim()) {
      return res.status(400).json({ error: { message: 'Symbol is required' } });
    }

    const normalizedStatus = typeof status === 'string' ? status.trim().toUpperCase() : 'PLANNED';
    if (!VALID_TRADE_STATUSES.has(normalizedStatus)) {
      return res.status(400).json({ error: { message: 'Invalid trade status' } });
    }

    const plannedEntryPaise = parseNonNegativeRupeesToPaise(plannedEntryPrice, 'Planned entry price');
    const stopLossPaise = parseNonNegativeRupeesToPaise(stopLossPrice, 'Stop loss price');
    const targetPaise = parseNonNegativeRupeesToPaise(targetPrice, 'Target price');
    const parsedEntryPaise = parseNonNegativeRupeesToPaise(entryPrice, 'Entry price');
    const avgEntryPaise = parsedEntryPaise !== null ? parsedEntryPaise : (plannedEntryPaise || 0);
    const avgExitPaise = parseNonNegativeRupeesToPaise(exitPrice, 'Exit price');
    const strikePaise =
      rawStrikePaise !== undefined && rawStrikePaise !== null && rawStrikePaise !== ''
        ? parseNonNegativePaise(rawStrikePaise, 'Strike price')
        : parseNonNegativeRupeesToPaise(strike, 'Strike price');

    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty < 1) {
      return res.status(400).json({ error: { message: 'Quantity must be a positive integer' } });
    }
    const qty = Math.floor(parsedQty);

    const parsedEnteredAt = enteredAt ? new Date(enteredAt) : new Date();
    if (Number.isNaN(parsedEnteredAt.getTime())) {
      return res.status(400).json({ error: { message: 'Invalid entry timestamp' } });
    }

    let parsedExitedAt = null;
    if (exitedAt) {
      parsedExitedAt = new Date(exitedAt);
      if (Number.isNaN(parsedExitedAt.getTime())) {
        return res.status(400).json({ error: { message: 'Invalid exit timestamp' } });
      }
    } else if (normalizedStatus === 'CLOSED') {
      parsedExitedAt = new Date();
    }

    const verifiedStrategyId = await resolveOwnedStrategyId(strategyId, req.user.id);
    const upperSegment = typeof segment === 'string' ? segment.trim().toUpperCase() : 'CE';
    const normalizedSegment = ['EQ', 'FUT', 'CE', 'PE'].includes(upperSegment) ? upperSegment : 'CE';
    const normalizedDirection = typeof direction === 'string' && direction.trim().toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG';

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

    if (normalizedStatus === 'CLOSED' && avgExitPaise !== null && avgEntryPaise !== null) {
      const pnlPerUnit = normalizedDirection === 'LONG' ? (avgExitPaise - avgEntryPaise) : (avgEntryPaise - avgExitPaise);
      grossPnlPaise = pnlPerUnit * qty;
      const calc = calculateTradeCharges(
        normalizedSegment,
        normalizedDirection,
        qty,
        avgEntryPaise,
        avgExitPaise,
        parsedEnteredAt,
        parsedExitedAt,
      );
      chargesPaise = calc.totalChargesPaise;
      chargesBreakdown = calc.breakdown;
      netPnlPaise = grossPnlPaise - chargesPaise;
    }

    const randomSuffix = crypto.randomBytes(6).toString('hex');
    const tradeKey = `manual_${req.user.id}_${Date.now()}_${randomSuffix}`;

    const trade = await Trade.create({
      userId: req.user.id,
      tradeKey,
      status: normalizedStatus,
      symbol: symbol.trim().toUpperCase(),
      rawSymbol: (typeof rawSymbol === 'string' && rawSymbol.trim() ? rawSymbol : symbol).trim().toUpperCase(),
      exchange: typeof exchange === 'string' && exchange.trim() ? exchange.trim().toUpperCase() : 'NFO',
      segment: normalizedSegment,
      expiry: expiry ? new Date(expiry) : null,
      strike: strikePaise,
      direction: normalizedDirection,
      entryQty: qty,
      exitQty: normalizedStatus === 'CLOSED' ? qty : 0,
      openQty: normalizedStatus === 'CLOSED' ? 0 : qty,
      avgEntryPaise,
      avgExitPaise,
      grossPnlPaise,
      chargesPaise,
      chargesBreakdown,
      netPnlPaise,
      strategyId: verifiedStrategyId,
      tags: sanitizeTags(tags),
      notes: typeof notes === 'string' ? notes.slice(0, 5000) : '',
      tradePlan: typeof tradePlan === 'string' ? tradePlan.slice(0, 5000) : '',
      plannedEntryPaise,
      stopLossPaise,
      targetPaise,
      isManual: true,
      enteredAt: parsedEnteredAt,
      exitedAt: parsedExitedAt,
    });

    await syncUserMultiLegGroupsService(req.user.id);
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

    if (notes !== undefined) {
      updateData.notes = typeof notes === 'string' ? notes.slice(0, 5000) : '';
    }
    if (tags !== undefined) {
      updateData.tags = sanitizeTags(tags);
    }
    if (strategyId !== undefined) {
      updateData.strategyId = await resolveOwnedStrategyId(strategyId, req.user.id);
    }
    if (tradePlan !== undefined) {
      updateData.tradePlan = typeof tradePlan === 'string' ? tradePlan.slice(0, 5000) : '';
    }
    if (plannedEntryPaise !== undefined) {
      updateData.plannedEntryPaise = parseNonNegativePaise(plannedEntryPaise, 'Planned entry price');
    }
    if (stopLossPaise !== undefined) {
      updateData.stopLossPaise = parseNonNegativePaise(stopLossPaise, 'Stop loss price');
    }
    if (targetPaise !== undefined) {
      updateData.targetPaise = parseNonNegativePaise(targetPaise, 'Target price');
    }
    if (status !== undefined) {
      const normalizedStatus = typeof status === 'string' ? status.trim().toUpperCase() : '';
      if (!VALID_TRADE_STATUSES.has(normalizedStatus)) {
        return res.status(400).json({ error: { message: 'Invalid trade status' } });
      }
      updateData.status = normalizedStatus;
    }

    // Handle exiting / closing trade only when closing or explicitly changing exit price
    let exitVal = null;
    if (exitPrice !== undefined && exitPrice !== '' && exitPrice !== null) {
      exitVal = parseNonNegativeRupeesToPaise(exitPrice, 'Exit price');
    } else if (rawAvgExitPaise !== undefined && rawAvgExitPaise !== null && rawAvgExitPaise !== '') {
      exitVal = parseNonNegativePaise(rawAvgExitPaise, 'Exit price');
    }

    const shouldUpdateExit =
      exitVal !== null &&
      (existingTrade.status !== 'CLOSED' || exitVal !== existingTrade.avgExitPaise);

    if (shouldUpdateExit) {
      const effectiveExitedAt = existingTrade.exitedAt || new Date();
      updateData.avgExitPaise = exitVal;
      updateData.status = 'CLOSED';
      updateData.exitedAt = effectiveExitedAt;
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
        effectiveExitedAt,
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

    await syncUserMultiLegGroupsService(req.user.id);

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

    // Clean up any associated lot matches and re-sync multi-leg groups
    await LotMatch.deleteMany({ tradeId: trade._id });
    await syncUserMultiLegGroupsService(req.user.id);

    res.status(200).json({
      message: 'Trade deleted successfully',
      deletedTradeId: req.params.id,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
