import crypto from 'crypto';
import { roundHalfAwayFromZero } from './utils/rounding.js';
import { calculateExecutionCharges } from './charges/chargesEngine.js';
import Trade from '../models/Trade.js';
import LotMatch from '../models/LotMatch.js';
import Execution from '../models/Execution.js';

/**
 * Creates a unique instrument stream key from an execution.
 * @param {object} exec
 * @returns {string}
 */
export function getInstrumentKey(exec) {
  const expiryStr = exec.expiry ? new Date(exec.expiry).toISOString() : 'NOEXP';
  const strikeStr = exec.strike !== null && exec.strike !== undefined ? exec.strike : 'NOSTRIKE';
  return `${exec.userId}:${exec.symbol}:${exec.exchange}:${exec.segment}:${expiryStr}:${strikeStr}`;
}

/**
 * Executes a signed position walk on an array of sorted executions
 * for a single instrument stream.
 *
 * Tracks running net position (BUY +qty, SELL -qty):
 *  - 0 -> non-zero: Opens a Trade (direction = LONG if +, SHORT if -)
 *  - Fills in trade direction: entries
 *  - Opposite fills: exits, paired FIFO against open entry lots
 *  - Position returning to 0: closes trade
 *  - Position flipping sign: split into exit lot + new trade entry
 *
 * @param {object[]} executions - executions sorted by executedAt ascending
 * @returns {object[]} array of trade plans { tradeData, lotMatches }
 */
export function walkPositionStream(executions) {
  if (!executions || executions.length === 0) return [];

  const trades = [];
  let currentTrade = null;
  let openLots = []; // FIFO queue of { execution, remainingQty, priceInPaise }
  let runningPosition = 0; // signed quantity

  for (const fill of executions) {
    let fillQtyRemaining = fill.quantity;

    while (fillQtyRemaining > 0) {
      // 1. If currently flat (runningPosition === 0), open a new trade
      if (runningPosition === 0) {
        const direction = fill.side === 'BUY' ? 'LONG' : 'SHORT';
        const tradeKey = crypto
          .createHash('sha256')
          .update(`${fill.userId}:${getInstrumentKey(fill)}:${fill._id || fill.orderId}`)
          .digest('hex');

        currentTrade = {
          userId: fill.userId,
          tradeKey,
          status: 'OPEN',
          symbol: fill.symbol,
          rawSymbol: fill.rawSymbol,
          exchange: fill.exchange,
          segment: fill.segment,
          expiry: fill.expiry,
          strike: fill.strike,
          direction,
          entryExecutions: [fill._id],
          exitExecutions: [],
          entryQty: fillQtyRemaining,
          exitQty: 0,
          openQty: fillQtyRemaining,
          avgEntryPaise: fill.priceInPaise,
          avgExitPaise: null,
          grossPnlPaise: 0,
          chargesPaise: 0,
          netPnlPaise: 0,
          enteredAt: fill.executedAt,
          exitedAt: null,
          lotMatches: [],
        };

        openLots.push({
          executionId: fill._id,
          remainingQty: fillQtyRemaining,
          priceInPaise: fill.priceInPaise,
          executedAt: fill.executedAt,
        });

        runningPosition = direction === 'LONG' ? fillQtyRemaining : -fillQtyRemaining;
        fillQtyRemaining = 0;
        trades.push(currentTrade);
        break;
      }

      const isLong = runningPosition > 0;
      const isEntry = (isLong && fill.side === 'BUY') || (!isLong && fill.side === 'SELL');

      if (isEntry) {
        // Add to existing open trade as entry lot
        if (!currentTrade.entryExecutions.some((id) => id.toString() === fill._id.toString())) {
          currentTrade.entryExecutions.push(fill._id);
        }

        currentTrade.entryQty += fillQtyRemaining;
        currentTrade.openQty += fillQtyRemaining;

        openLots.push({
          executionId: fill._id,
          remainingQty: fillQtyRemaining,
          priceInPaise: fill.priceInPaise,
          executedAt: fill.executedAt,
        });

        runningPosition += fill.side === 'BUY' ? fillQtyRemaining : -fillQtyRemaining;
        fillQtyRemaining = 0;
      } else {
        // Opposite side: Exit fill matched FIFO against open lots
        const oldestEntry = openLots[0];
        const matchQty = Math.min(oldestEntry.remainingQty, fillQtyRemaining);

        // Calculate lot gross P&L: (exit - entry) for LONG, (entry - exit) for SHORT
        const grossPnlPaise =
          currentTrade.direction === 'LONG'
            ? (fill.priceInPaise - oldestEntry.priceInPaise) * matchQty
            : (oldestEntry.priceInPaise - fill.priceInPaise) * matchQty;

        const lotMatch = {
          userId: fill.userId,
          entryExecutionId: oldestEntry.executionId,
          exitExecutionId: fill._id,
          quantity: matchQty,
          entryPriceInPaise: oldestEntry.priceInPaise,
          exitPriceInPaise: fill.priceInPaise,
          direction: currentTrade.direction,
          grossPnlPaise,
          exitedAt: fill.executedAt,
        };

        currentTrade.lotMatches.push(lotMatch);
        currentTrade.grossPnlPaise += grossPnlPaise;
        currentTrade.exitQty += matchQty;
        currentTrade.openQty -= matchQty;
        currentTrade.exitedAt = fill.executedAt;

        if (!currentTrade.exitExecutions.some((id) => id.toString() === fill._id.toString())) {
          currentTrade.exitExecutions.push(fill._id);
        }

        oldestEntry.remainingQty -= matchQty;
        if (oldestEntry.remainingQty === 0) {
          openLots.shift();
        }

        fillQtyRemaining -= matchQty;
        runningPosition += fill.side === 'BUY' ? matchQty : -matchQty;

        // Position returned to 0 closes the trade
        if (runningPosition === 0) {
          currentTrade.status = 'CLOSED';
        }
      }
    }
  }

  // Calculate weighted averages and charges for each generated trade
  for (const trade of trades) {
    // Weighted avg entry
    const totalEntryValue = trade.lotMatches.reduce(
      (sum, lot) => sum + lot.quantity * lot.entryPriceInPaise,
      0,
    );
    trade.avgEntryPaise = trade.exitQty > 0
      ? roundHalfAwayFromZero(totalEntryValue / trade.exitQty)
      : trade.avgEntryPaise;

    // Weighted avg exit
    if (trade.exitQty > 0) {
      const totalExitValue = trade.lotMatches.reduce(
        (sum, lot) => sum + lot.quantity * lot.exitPriceInPaise,
        0,
      );
      trade.avgExitPaise = roundHalfAwayFromZero(totalExitValue / trade.exitQty);
    }

    // Assign estimated regulatory charges
    trade.chargesPaise = trade.lotMatches.reduce((sum, lot) => {
      const entryCharges = calculateExecutionCharges({
        segment: trade.segment,
        side: trade.direction === 'LONG' ? 'BUY' : 'SELL',
        quantity: lot.quantity,
        priceInPaise: lot.entryPriceInPaise,
        executedAt: trade.enteredAt,
      });
      const exitCharges = calculateExecutionCharges({
        segment: trade.segment,
        side: trade.direction === 'LONG' ? 'SELL' : 'BUY',
        quantity: lot.quantity,
        priceInPaise: lot.exitPriceInPaise,
        executedAt: lot.exitedAt,
      });
      return sum + entryCharges.totalChargesPaise + exitCharges.totalChargesPaise;
    }, 0);

    trade.netPnlPaise = trade.grossPnlPaise - trade.chargesPaise;
  }

  return trades;
}

/**
 * Re-walks executions for a user and UPSERTs Trade and LotMatch documents
 * preserving user notes, tags, and strategies.
 *
 * @param {string} userId
 * @returns {Promise<object>} matching summary
 */
export async function matchUserExecutionsService(userId) {
  // Fetch all user executions in chronological order
  const allExecutions = await Execution.find({ userId })
    .sort({ executedAt: 1, _id: 1 })
    .lean();

  if (!allExecutions || allExecutions.length === 0) {
    return { tradesCreated: 0, tradesUpdated: 0, lotMatchesCreated: 0 };
  }

  // Group by instrument stream key
  const streams = new Map();
  for (const exec of allExecutions) {
    const key = getInstrumentKey(exec);
    if (!streams.has(key)) {
      streams.set(key, []);
    }
    streams.get(key).push(exec);
  }

  let tradesCreated = 0;
  let tradesUpdated = 0;
  let lotMatchesCreated = 0;

  for (const [, streamExecs] of streams.entries()) {
    const plannedTrades = walkPositionStream(streamExecs);

    for (const plan of plannedTrades) {
      const { lotMatches, ...tradeFields } = plan;

      // Upsert Trade by deterministic tradeKey
      const existingTrade = await Trade.findOne({
        tradeKey: tradeFields.tradeKey,
      });

      let tradeDoc;
      if (existingTrade) {
        // Update trade figures while PRESERVING notes, tags, and strategyId
        Object.assign(existingTrade, {
          status: tradeFields.status,
          entryExecutions: tradeFields.entryExecutions,
          exitExecutions: tradeFields.exitExecutions,
          entryQty: tradeFields.entryQty,
          exitQty: tradeFields.exitQty,
          openQty: tradeFields.openQty,
          avgEntryPaise: tradeFields.avgEntryPaise,
          avgExitPaise: tradeFields.avgExitPaise,
          grossPnlPaise: tradeFields.grossPnlPaise,
          chargesPaise: tradeFields.chargesPaise,
          netPnlPaise: tradeFields.netPnlPaise,
          exitedAt: tradeFields.exitedAt,
        });
        tradeDoc = await existingTrade.save();
        tradesUpdated++;
      } else {
        tradeDoc = await Trade.create(tradeFields);
        tradesCreated++;
      }

      // Re-create LotMatches for this trade
      await LotMatch.deleteMany({ tradeId: tradeDoc._id });

      if (lotMatches.length > 0) {
        const lotsToInsert = lotMatches.map((l) => ({
          ...l,
          tradeId: tradeDoc._id,
        }));
        await LotMatch.insertMany(lotsToInsert);
        lotMatchesCreated += lotsToInsert.length;
      }
    }
  }

  return {
    tradesCreated,
    tradesUpdated,
    lotMatchesCreated,
    totalProcessed: allExecutions.length,
  };
}
