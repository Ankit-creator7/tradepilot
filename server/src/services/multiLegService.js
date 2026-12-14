import crypto from 'crypto';
import Trade from '../models/Trade.js';
import MultiLegGroup from '../models/MultiLegGroup.js';
import { roundHalfAwayFromZero } from './utils/rounding.js';

const DEFAULT_ENTRY_WINDOW_MINUTES = 10;

const STRATEGY_META = {
  LONG_STRADDLE: { label: 'Long Straddle', category: 'VOLATILITY', bias: 'VOLATILITY_LONG' },
  SHORT_STRADDLE: { label: 'Short Straddle', category: 'VOLATILITY', bias: 'VOLATILITY_SHORT' },
  LONG_STRANGLE: { label: 'Long Strangle', category: 'VOLATILITY', bias: 'VOLATILITY_LONG' },
  SHORT_STRANGLE: { label: 'Short Strangle', category: 'VOLATILITY', bias: 'VOLATILITY_SHORT' },
  BULL_CALL_SPREAD: { label: 'Bull Call Spread', category: 'DIRECTIONAL_SPREAD', bias: 'BULLISH' },
  BEAR_CALL_SPREAD: { label: 'Bear Call Spread', category: 'DIRECTIONAL_SPREAD', bias: 'BEARISH' },
  BULL_PUT_SPREAD: { label: 'Bull Put Spread', category: 'DIRECTIONAL_SPREAD', bias: 'BULLISH' },
  BEAR_PUT_SPREAD: { label: 'Bear Put Spread', category: 'DIRECTIONAL_SPREAD', bias: 'BEARISH' },
  IRON_CONDOR: { label: 'Iron Condor', category: 'DEFINED_RISK', bias: 'NEUTRAL' },
  REVERSE_IRON_CONDOR: { label: 'Reverse Iron Condor', category: 'DEFINED_RISK', bias: 'VOLATILITY_LONG' },
  IRON_BUTTERFLY: { label: 'Iron Butterfly', category: 'DEFINED_RISK', bias: 'NEUTRAL' },
  REVERSE_IRON_BUTTERFLY: { label: 'Reverse Iron Butterfly', category: 'DEFINED_RISK', bias: 'VOLATILITY_LONG' },
  SYNTHETIC_LONG: { label: 'Synthetic Long', category: 'SYNTHETIC', bias: 'BULLISH' },
  SYNTHETIC_SHORT: { label: 'Synthetic Short', category: 'SYNTHETIC', bias: 'BEARISH' },
  RISK_REVERSAL: { label: 'Risk Reversal', category: 'SYNTHETIC', bias: 'NEUTRAL' },
  CALENDAR_SPREAD: { label: 'Calendar Spread', category: 'TIME_SPREAD', bias: 'NEUTRAL' },
  DIAGONAL_SPREAD: { label: 'Diagonal Spread', category: 'TIME_SPREAD', bias: 'NEUTRAL' },
};

function isUtcMidnight(dateVal) {
  if (!dateVal) return false;
  const d = new Date(dateVal);
  return (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  );
}

function areEntriesCompatible(legs, entryWindowMinutes = DEFAULT_ENTRY_WINDOW_MINUTES) {
  if (!legs.length) return false;
  const times = legs.map((l) => new Date(l.enteredAt).getTime());
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const diffMinutes = (maxTime - minTime) / (1000 * 60);

  const allDateOnly = legs.every((l) => isUtcMidnight(l.enteredAt));
  if (allDateOnly) {
    // Date-only broker exports (e.g. Groww P&L CSV) share the exact UTC midnight timestamp
    return diffMinutes === 0;
  }

  return diffMinutes <= entryWindowMinutes;
}

function getEffectiveEntryPrice(trade) {
  if (trade.avgEntryPaise && trade.avgEntryPaise > 0) return trade.avgEntryPaise;
  if (trade.plannedEntryPaise && trade.plannedEntryPaise > 0) return trade.plannedEntryPaise;
  return 0;
}

function getEffectiveQuantity(trade) {
  return trade.entryQty || trade.exitQty || 0;
}

function isOptionTrade(trade) {
  return (
    (trade.segment === 'CE' || trade.segment === 'PE') &&
    trade.strike !== null &&
    trade.strike !== undefined &&
    trade.expiry !== null &&
    trade.expiry !== undefined &&
    getEffectiveQuantity(trade) > 0
  );
}

function sameExpiry(a, b) {
  if (!a.expiry || !b.expiry) return false;
  return new Date(a.expiry).toISOString().slice(0, 10) === new Date(b.expiry).toISOString().slice(0, 10);
}

/**
 * Classifies a 4-leg option combo sharing the same symbol, exchange, expiry, and quantity.
 * Supports Iron Condor, Iron Butterfly, Reverse Iron Condor, and Reverse Iron Butterfly.
 */
export function classifyFourLegCombo(legs) {
  if (legs.length !== 4) return null;

  const qty = getEffectiveQuantity(legs[0]);
  if (!legs.every((l) => getEffectiveQuantity(l) === qty)) return null;

  const calls = legs.filter((l) => l.segment === 'CE').sort((a, b) => a.strike - b.strike);
  const puts = legs.filter((l) => l.segment === 'PE').sort((a, b) => a.strike - b.strike);
  if (calls.length !== 2 || puts.length !== 2) return null;

  const [lowPut, highPut] = puts;
  const [lowCall, highCall] = calls;

  // Classic Iron Condor / Butterfly: Long lower Put, Short higher Put, Short lower Call, Long higher Call
  const isClassicShortBody =
    lowPut.direction === 'LONG' &&
    highPut.direction === 'SHORT' &&
    lowCall.direction === 'SHORT' &&
    highCall.direction === 'LONG' &&
    lowPut.strike < highPut.strike &&
    highPut.strike <= lowCall.strike &&
    lowCall.strike < highCall.strike;

  if (isClassicShortBody) {
    const type = highPut.strike === lowCall.strike ? 'IRON_BUTTERFLY' : 'IRON_CONDOR';
    return {
      strategyType: type,
      orderedLegs: [lowPut, highPut, lowCall, highCall],
      wingWidthPaise: Math.max(highPut.strike - lowPut.strike, highCall.strike - lowCall.strike),
    };
  }

  // Reverse Iron Condor / Butterfly: Short outer wings, Long inner body
  const isReverseLongBody =
    lowPut.direction === 'SHORT' &&
    highPut.direction === 'LONG' &&
    lowCall.direction === 'LONG' &&
    highCall.direction === 'SHORT' &&
    lowPut.strike < highPut.strike &&
    highPut.strike <= lowCall.strike &&
    lowCall.strike < highCall.strike;

  if (isReverseLongBody) {
    const type = highPut.strike === lowCall.strike ? 'REVERSE_IRON_BUTTERFLY' : 'REVERSE_IRON_CONDOR';
    return {
      strategyType: type,
      orderedLegs: [lowPut, highPut, lowCall, highCall],
      wingWidthPaise: Math.max(highPut.strike - lowPut.strike, highCall.strike - lowCall.strike),
    };
  }

  return null;
}

/**
 * Classifies a 2-leg same-expiry option pair with matching quantities.
 * Returns classification with priority rank (lower rank = tighter structural match).
 */
export function classifyTwoLegSameExpiry(legA, legB) {
  const qtyA = getEffectiveQuantity(legA);
  const qtyB = getEffectiveQuantity(legB);
  if (qtyA !== qtyB || qtyA <= 0) return null;

  // 1. Call + Put combinations (Straddle, Strangle, Synthetic, Risk Reversal)
  if (legA.segment !== legB.segment) {
    const callLeg = legA.segment === 'CE' ? legA : legB;
    const putLeg = legA.segment === 'PE' ? legA : legB;

    if (callLeg.direction === putLeg.direction) {
      const isLong = callLeg.direction === 'LONG';
      if (callLeg.strike === putLeg.strike) {
        return {
          strategyType: isLong ? 'LONG_STRADDLE' : 'SHORT_STRADDLE',
          orderedLegs: [callLeg, putLeg],
          priority: 1,
          wingWidthPaise: null,
        };
      }
      if (callLeg.strike > putLeg.strike) {
        return {
          strategyType: isLong ? 'LONG_STRANGLE' : 'SHORT_STRANGLE',
          orderedLegs: [putLeg, callLeg],
          priority: 2,
          wingWidthPaise: null,
        };
      }
      // Inverted strangle (callStrike < putStrike)
      return {
        strategyType: isLong ? 'LONG_STRANGLE' : 'SHORT_STRANGLE',
        orderedLegs: [callLeg, putLeg],
        priority: 3,
        wingWidthPaise: null,
      };
    }

    // Opposite directions across CE & PE
    if (callLeg.strike === putLeg.strike) {
      const type = callLeg.direction === 'LONG' ? 'SYNTHETIC_LONG' : 'SYNTHETIC_SHORT';
      return {
        strategyType: type,
        orderedLegs: [callLeg, putLeg],
        priority: 1,
        wingWidthPaise: null,
      };
    }

    return {
      strategyType: 'RISK_REVERSAL',
      orderedLegs: [putLeg, callLeg],
      priority: 4,
      wingWidthPaise: null,
    };
  }

  // 2. Same option type (CE+CE or PE+PE) with opposite directions & distinct strikes -> Vertical Spreads
  if (legA.segment === legB.segment && legA.direction !== legB.direction && legA.strike !== legB.strike) {
    const [lowLeg, highLeg] = legA.strike < legB.strike ? [legA, legB] : [legB, legA];
    const width = highLeg.strike - lowLeg.strike;

    if (lowLeg.segment === 'CE') {
      const type = lowLeg.direction === 'LONG' ? 'BULL_CALL_SPREAD' : 'BEAR_CALL_SPREAD';
      return {
        strategyType: type,
        orderedLegs: [lowLeg, highLeg],
        priority: 2,
        wingWidthPaise: width,
      };
    }

    const type = highLeg.direction === 'SHORT' ? 'BULL_PUT_SPREAD' : 'BEAR_PUT_SPREAD';
    return {
      strategyType: type,
      orderedLegs: [lowLeg, highLeg],
      priority: 2,
      wingWidthPaise: width,
    };
  }

  return null;
}

/**
 * Classifies a 2-leg cross-expiry option pair (Calendar / Diagonal Spread).
 * Only paired when entries have intraday timestamps within the entry window.
 */
export function classifyTimeSpread(legA, legB) {
  if (sameExpiry(legA, legB)) return null;
  if (legA.segment !== legB.segment) return null;
  if (legA.direction === legB.direction) return null;
  if (getEffectiveQuantity(legA) !== getEffectiveQuantity(legB)) return null;

  const ordered = new Date(legA.expiry) < new Date(legB.expiry) ? [legA, legB] : [legB, legA];
  const type = legA.strike === legB.strike ? 'CALENDAR_SPREAD' : 'DIAGONAL_SPREAD';
  return {
    strategyType: type,
    orderedLegs: ordered,
    priority: 5,
    wingWidthPaise: null,
  };
}

function buildGroupObject(classification, userId) {
  const { strategyType, orderedLegs, wingWidthPaise } = classification;
  const meta = STRATEGY_META[strategyType];

  const sortedIds = orderedLegs
    .map((l) => l.tradeKey || l._id?.toString() || `${l.rawSymbol}:${l.enteredAt}`)
    .sort();
  const groupKey = crypto
    .createHash('sha256')
    .update(`${userId}:${strategyType}:${sortedIds.join('|')}`)
    .digest('hex');

  let netEntryPremiumPaise = 0;
  let grossPnlPaise = 0;
  let chargesPaise = 0;
  let netPnlPaise = 0;
  let totalQuantity = 0;

  const formattedLegs = orderedLegs.map((leg) => {
    const qty = getEffectiveQuantity(leg);
    const entryPaise = getEffectiveEntryPrice(leg);
    // SHORT receives cash (+), LONG pays cash (-)
    const cashFlow = leg.direction === 'SHORT' ? entryPaise * qty : -(entryPaise * qty);
    netEntryPremiumPaise += cashFlow;
    grossPnlPaise += leg.grossPnlPaise || 0;
    chargesPaise += leg.chargesPaise || 0;
    netPnlPaise += leg.netPnlPaise || 0;
    totalQuantity += qty;

    return {
      tradeId: leg._id || null,
      rawSymbol: leg.rawSymbol || leg.symbol,
      segment: leg.segment,
      direction: leg.direction,
      strike: leg.strike,
      expiry: leg.expiry,
      quantity: qty,
      avgEntryPaise: entryPaise,
      avgExitPaise: leg.avgExitPaise ?? null,
      grossPnlPaise: leg.grossPnlPaise || 0,
      chargesPaise: leg.chargesPaise || 0,
      netPnlPaise: leg.netPnlPaise || 0,
      status: leg.status,
    };
  });

  // Compute defined risk max profit / max loss for bounded structures (integer paise)
  const legQty = getEffectiveQuantity(orderedLegs[0]);
  let maxProfitPaise = null;
  let maxLossPaise = null;

  if (
    strategyType === 'IRON_CONDOR' ||
    strategyType === 'IRON_BUTTERFLY' ||
    strategyType === 'BULL_PUT_SPREAD' ||
    strategyType === 'BEAR_CALL_SPREAD'
  ) {
    if (netEntryPremiumPaise > 0 && wingWidthPaise) {
      maxProfitPaise = netEntryPremiumPaise;
      maxLossPaise = Math.max(0, wingWidthPaise * legQty - netEntryPremiumPaise);
    }
  } else if (
    strategyType === 'BULL_CALL_SPREAD' ||
    strategyType === 'BEAR_PUT_SPREAD' ||
    strategyType === 'REVERSE_IRON_CONDOR' ||
    strategyType === 'REVERSE_IRON_BUTTERFLY'
  ) {
    if (netEntryPremiumPaise < 0 && wingWidthPaise) {
      const debitPaid = Math.abs(netEntryPremiumPaise);
      maxLossPaise = debitPaid;
      maxProfitPaise = Math.max(0, wingWidthPaise * legQty - debitPaid);
    }
  } else if (strategyType === 'LONG_STRADDLE' || strategyType === 'LONG_STRANGLE') {
    if (netEntryPremiumPaise < 0) {
      maxLossPaise = Math.abs(netEntryPremiumPaise);
    }
  } else if (strategyType === 'SHORT_STRADDLE' || strategyType === 'SHORT_STRANGLE') {
    if (netEntryPremiumPaise > 0) {
      maxProfitPaise = netEntryPremiumPaise;
    }
  }

  let status = 'OPEN';
  if (orderedLegs.every((l) => l.status === 'CLOSED')) {
    status = 'CLOSED';
  } else if (orderedLegs.every((l) => l.status === 'PLANNED')) {
    status = 'PLANNED';
  }

  const enteredTimes = orderedLegs.map((l) => new Date(l.enteredAt).getTime());
  const enteredAt = new Date(Math.min(...enteredTimes));

  let exitedAt = null;
  if (status === 'CLOSED') {
    const exitTimes = orderedLegs
      .map((l) => (l.exitedAt ? new Date(l.exitedAt).getTime() : null))
      .filter((t) => t !== null);
    if (exitTimes.length > 0) {
      exitedAt = new Date(Math.max(...exitTimes));
    }
  }

  const allDateOnly = orderedLegs.every((l) => isUtcMidnight(l.enteredAt));

  return {
    userId,
    groupKey,
    strategyType,
    strategyLabel: meta.label,
    category: meta.category,
    bias: meta.bias,
    symbol: orderedLegs[0].symbol,
    exchange: orderedLegs[0].exchange,
    expiry: orderedLegs.every((l) => sameExpiry(l, orderedLegs[0])) ? orderedLegs[0].expiry : null,
    status,
    tradeIds: orderedLegs.map((l) => l._id).filter(Boolean),
    legs: formattedLegs,
    legCount: orderedLegs.length,
    totalQuantity,
    netEntryPremiumPaise: roundHalfAwayFromZero(netEntryPremiumPaise),
    grossPnlPaise,
    chargesPaise,
    netPnlPaise,
    maxProfitPaise,
    maxLossPaise,
    detectionConfidence: allDateOnly ? 'MEDIUM' : 'HIGH',
    enteredAt,
    exitedAt,
  };
}

/**
 * Pure deterministic multi-leg strategy detection across an array of trades.
 * Groups simultaneous/same-session option legs into Iron Condors, Iron Butterflies,
 * Straddles, Strangles, Vertical Spreads, Synthetics, and Calendar/Diagonal spreads.
 *
 * @param {object[]} trades
 * @param {object} [options]
 * @param {number} [options.entryWindowMinutes=10]
 * @returns {object[]} detected multi-leg group objects
 */
export function detectMultiLegStrategies(trades, options = {}) {
  const entryWindowMinutes = options.entryWindowMinutes ?? DEFAULT_ENTRY_WINDOW_MINUTES;
  if (!trades || trades.length < 2) return [];

  const optionTrades = trades
    .filter(isOptionTrade)
    .sort((a, b) => new Date(a.enteredAt) - new Date(b.enteredAt));

  if (optionTrades.length < 2) return [];

  // Bucket by symbol + exchange
  const symbolBuckets = new Map();
  for (const t of optionTrades) {
    const bucketKey = `${t.symbol}:${t.exchange}`;
    if (!symbolBuckets.has(bucketKey)) symbolBuckets.set(bucketKey, []);
    symbolBuckets.get(bucketKey).push(t);
  }

  const detectedGroups = [];
  const usedKeys = new Set();
  const tradeIdsMap = new Map();
  optionTrades.forEach((t, idx) => {
    tradeIdsMap.set(t, t._id ? t._id.toString() : t.tradeKey || `idx-${idx}`);
  });
  const legKey = (t) => tradeIdsMap.get(t);

  for (const [, bucketTrades] of symbolBuckets.entries()) {
    const userId = bucketTrades[0].userId;

    // Sub-bucket by expiry for 4-leg and 2-leg same-expiry passes
    const expiryBuckets = new Map();
    for (const t of bucketTrades) {
      const expKey = new Date(t.expiry).toISOString().slice(0, 10);
      if (!expiryBuckets.has(expKey)) expiryBuckets.set(expKey, []);
      expiryBuckets.get(expKey).push(t);
    }

    for (const [, expTrades] of expiryBuckets.entries()) {
      // Pass 1: 4-leg combos (Iron Condor / Iron Butterfly / Reverse)
      for (let i = 0; i < expTrades.length; i++) {
        if (usedKeys.has(legKey(expTrades[i]))) continue;
        // Group candidate window
        const anchor = expTrades[i];
        const windowLegs = expTrades.filter(
          (t) =>
            !usedKeys.has(legKey(t)) &&
            areEntriesCompatible([anchor, t], entryWindowMinutes) &&
            getEffectiveQuantity(t) === getEffectiveQuantity(anchor),
        );

        if (windowLegs.length >= 4) {
          // Search 4-leg combination starting with anchor
          let matchedFour = null;
          for (let a = 1; a < windowLegs.length && !matchedFour; a++) {
            for (let b = a + 1; b < windowLegs.length && !matchedFour; b++) {
              for (let c = b + 1; c < windowLegs.length && !matchedFour; c++) {
                const candidate = [anchor, windowLegs[a], windowLegs[b], windowLegs[c]];
                if (!areEntriesCompatible(candidate, entryWindowMinutes)) continue;
                const classified = classifyFourLegCombo(candidate);
                if (classified) matchedFour = classified;
              }
            }
          }

          if (matchedFour) {
            for (const leg of matchedFour.orderedLegs) {
              usedKeys.add(legKey(leg));
            }
            detectedGroups.push(buildGroupObject(matchedFour, userId));
          }
        }
      }

      // Pass 2: 2-leg same-expiry pairs (rank best structural pairs first)
      const pairCandidates = [];
      for (let i = 0; i < expTrades.length; i++) {
        if (usedKeys.has(legKey(expTrades[i]))) continue;
        for (let j = i + 1; j < expTrades.length; j++) {
          if (usedKeys.has(legKey(expTrades[j]))) continue;
          if (!areEntriesCompatible([expTrades[i], expTrades[j]], entryWindowMinutes)) continue;

          const classified = classifyTwoLegSameExpiry(expTrades[i], expTrades[j]);
          if (classified) {
            pairCandidates.push({
              legA: expTrades[i],
              legB: expTrades[j],
              classified,
              strikeGap: Math.abs(expTrades[i].strike - expTrades[j].strike),
            });
          }
        }
      }

      pairCandidates.sort(
        (a, b) => a.classified.priority - b.classified.priority || a.strikeGap - b.strikeGap,
      );

      for (const candidate of pairCandidates) {
        const keyA = legKey(candidate.legA);
        const keyB = legKey(candidate.legB);
        if (usedKeys.has(keyA) || usedKeys.has(keyB)) continue;

        usedKeys.add(keyA);
        usedKeys.add(keyB);
        detectedGroups.push(buildGroupObject(candidate.classified, userId));
      }
    }

    // Pass 3: Cross-expiry Calendar / Diagonal spreads (requires intraday timestamps)
    const remaining = bucketTrades.filter(
      (t) => !usedKeys.has(legKey(t)) && !isUtcMidnight(t.enteredAt),
    );

    for (let i = 0; i < remaining.length; i++) {
      const legA = remaining[i];
      if (usedKeys.has(legKey(legA))) continue;
      for (let j = i + 1; j < remaining.length; j++) {
        const legB = remaining[j];
        if (usedKeys.has(legKey(legB))) continue;
        if (!areEntriesCompatible([legA, legB], entryWindowMinutes)) continue;

        const classified = classifyTimeSpread(legA, legB);
        if (classified) {
          usedKeys.add(legKey(legA));
          usedKeys.add(legKey(legB));
          detectedGroups.push(buildGroupObject(classified, userId));
          break;
        }
      }
    }
  }

  return detectedGroups.sort((a, b) => new Date(b.enteredAt) - new Date(a.enteredAt));
}

/**
 * Detects and syncs multi-leg strategy groups for a user in MongoDB,
 * preserving user notes on surviving groups and clearing stale ones.
 *
 * @param {string} userId
 * @returns {Promise<{ detectedCount: number, groups: object[] }>}
 */
export async function syncUserMultiLegGroupsService(userId) {
  const trades = await Trade.find({ userId }).sort({ enteredAt: 1 }).lean();
  const detected = detectMultiLegStrategies(trades);

  const existingGroups = await MultiLegGroup.find({ userId }).lean();
  const existingByKey = new Map(existingGroups.map((g) => [g.groupKey, g]));

  const activeKeys = new Set();
  const savedGroups = [];

  for (const group of detected) {
    activeKeys.add(group.groupKey);
    const existing = existingByKey.get(group.groupKey);

    if (existing) {
      const updated = await MultiLegGroup.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            ...group,
            notes: existing.notes || '',
          },
        },
        { new: true },
      ).lean();
      savedGroups.push(updated);
    } else {
      const created = await MultiLegGroup.create(group);
      savedGroups.push(created.toObject());
    }
  }

  // Remove stale groups whose legs no longer exist or changed
  const staleKeys = existingGroups
    .filter((g) => !activeKeys.has(g.groupKey))
    .map((g) => g.groupKey);
  if (staleKeys.length > 0) {
    await MultiLegGroup.deleteMany({ userId, groupKey: { $in: staleKeys } });
  }

  return {
    detectedCount: savedGroups.length,
    groups: savedGroups,
  };
}

/**
 * Fetches multi-leg groups for a user along with summary stats by strategy type.
 */
export async function getUserMultiLegGroupsService(userId) {
  const groups = await MultiLegGroup.find({ userId })
    .sort({ enteredAt: -1 })
    .lean();

  const summaryMap = new Map();
  let totalNetPnlPaise = 0;
  let totalChargesPaise = 0;
  let winCount = 0;
  let closedCount = 0;

  for (const g of groups) {
    if (g.status === 'CLOSED') {
      closedCount++;
      totalNetPnlPaise += g.netPnlPaise || 0;
      totalChargesPaise += g.chargesPaise || 0;
      if ((g.netPnlPaise || 0) > 0) winCount++;
    }

    if (!summaryMap.has(g.strategyType)) {
      summaryMap.set(g.strategyType, {
        strategyType: g.strategyType,
        strategyLabel: g.strategyLabel,
        category: g.category,
        count: 0,
        closedCount: 0,
        winCount: 0,
        netPnlPaise: 0,
      });
    }
    const bucket = summaryMap.get(g.strategyType);
    bucket.count++;
    if (g.status === 'CLOSED') {
      bucket.closedCount++;
      bucket.netPnlPaise += g.netPnlPaise || 0;
      if ((g.netPnlPaise || 0) > 0) bucket.winCount++;
    }
  }

  const byStrategyType = Array.from(summaryMap.values()).map((b) => ({
    ...b,
    winRate: b.closedCount > 0 ? roundHalfAwayFromZero((b.winCount / b.closedCount) * 100) : 0,
  }));

  return {
    totalGroups: groups.length,
    closedCount,
    winRate: closedCount > 0 ? roundHalfAwayFromZero((winCount / closedCount) * 100) : 0,
    totalNetPnlPaise,
    totalChargesPaise,
    byStrategyType,
    groups,
  };
}
