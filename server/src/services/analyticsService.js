import Trade from '../models/Trade.js';
import LotMatch from '../models/LotMatch.js';
import Strategy from '../models/Strategy.js';
import { roundHalfAwayFromZero } from './utils/rounding.js';

/**
 * Calculates comprehensive analytics for a user:
 * 1. Overview metrics (win rate, profit factor, expectancy, max drawdown)
 * 2. Cumulative P&L timeline (for equity curve chart)
 * 3. Daily P&L breakdown (grouped by exit date in IST)
 * 4. Strategy-wise performance breakdown
 * 5. Tag & behavioral performance (which mistakes cost the most money)
 *
 * @param {string} userId
 * @returns {Promise<object>}
 */
export async function getUserAnalyticsService(userId) {
  const trades = await Trade.find({ userId, status: 'CLOSED' })
    .populate('strategyId')
    .sort({ enteredAt: 1 })
    .lean();

  const totalClosedTrades = trades.length;

  if (totalClosedTrades === 0) {
    return {
      overview: {
        totalTrades: 0,
        winRate: 0,
        profitFactor: 0,
        avgWinPaise: 0,
        avgLossPaise: 0,
        maxDrawdownPaise: 0,
        expectancyPaise: 0,
        totalGrossPnlPaise: 0,
        totalChargesPaise: 0,
        totalNetPnlPaise: 0,
      },
      cumulativePnl: [],
      dailyPnl: [],
      weeklyPnl: [],
      monthlyPnl: [],
      yearlyPnl: [],
      strategyBreakdown: [],
      tagBreakdown: [],
    };
  }

  // 1. Overview Metrics
  let winningTradesCount = 0;
  let losingTradesCount = 0;
  let sumWinningPnlPaise = 0;
  let sumLosingPnlPaise = 0;
  let totalGrossPnlPaise = 0;
  let totalChargesPaise = 0;
  let totalNetPnlPaise = 0;

  // For drawdown calculation
  let runningCumulativePnl = 0;
  let peakCumulativePnl = 0;
  let maxDrawdownPaise = 0;

  const cumulativePnlTimeline = [];

  for (const t of trades) {
    const netPnl = t.netPnlPaise || 0;
    const grossPnl = t.grossPnlPaise || 0;
    const charges = t.chargesPaise || 0;

    totalGrossPnlPaise += grossPnl;
    totalChargesPaise += charges;
    totalNetPnlPaise += netPnl;

    if (netPnl > 0) {
      winningTradesCount++;
      sumWinningPnlPaise += netPnl;
    } else if (netPnl < 0) {
      losingTradesCount++;
      sumLosingPnlPaise += Math.abs(netPnl);
    }

    runningCumulativePnl += netPnl;
    if (runningCumulativePnl > peakCumulativePnl) {
      peakCumulativePnl = runningCumulativePnl;
    }
    const currentDrawdown = peakCumulativePnl - runningCumulativePnl;
    if (currentDrawdown > maxDrawdownPaise) {
      maxDrawdownPaise = currentDrawdown;
    }

    cumulativePnlTimeline.push({
      date: t.enteredAt ? new Date(t.enteredAt).toISOString().split('T')[0] : '',
      symbol: t.rawSymbol,
      tradeNetPnlPaise: netPnl,
      cumulativeNetPnlPaise: runningCumulativePnl,
    });
  }

  const winRate =
    totalClosedTrades > 0
      ? roundHalfAwayFromZero((winningTradesCount / totalClosedTrades) * 100)
      : 0;

  const avgWinPaise =
    winningTradesCount > 0
      ? roundHalfAwayFromZero(sumWinningPnlPaise / winningTradesCount)
      : 0;

  const avgLossPaise =
    losingTradesCount > 0
      ? roundHalfAwayFromZero(sumLosingPnlPaise / losingTradesCount)
      : 0;

  const profitFactor =
    sumLosingPnlPaise > 0
      ? parseFloat((sumWinningPnlPaise / sumLosingPnlPaise).toFixed(2))
      : sumWinningPnlPaise > 0
      ? 999
      : 0;

  // Expectancy = (winRate * avgWin) - ((1 - winRate) * avgLoss)
  const expectancyPaise = roundHalfAwayFromZero(
    (winningTradesCount / totalClosedTrades) * avgWinPaise -
      (losingTradesCount / totalClosedTrades) * avgLossPaise,
  );

  // 2. Multi-Timeframe P&L Breakdowns (Daily, Weekly, Monthly, Yearly)
  const lotMatches = await LotMatch.find({ userId })
    .sort({ exitedAt: 1 })
    .lean();

  const dailyMap = new Map();
  const weeklyMap = new Map();
  const monthlyMap = new Map();
  const yearlyMap = new Map();

  function addToMap(map, key, label, pnlPaise) {
    if (!map.has(key)) {
      map.set(key, { date: label, key, grossPnlPaise: 0, tradeCount: 0 });
    }
    const item = map.get(key);
    item.grossPnlPaise += pnlPaise;
    item.tradeCount += 1;
  }

  function getKeys(dateObj) {
    const d = new Date(dateObj);
    const dayKey = d.toISOString().split('T')[0];
    const dayLabel = `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })}`;

    // Monday of the week
    const dayOfWeek = d.getDay();
    const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    const monday = new Date(new Date(d).setDate(diff));
    const weekKey = monday.toISOString().split('T')[0];
    const weekLabel = `Wk ${monday.getDate()} ${monday.toLocaleString('en-US', { month: 'short' })}`;

    // Month
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });

    // Year
    const yearKey = `${d.getFullYear()}`;
    const yearLabel = `${d.getFullYear()}`;

    return { dayKey, dayLabel, weekKey, weekLabel, monthKey, monthLabel, yearKey, yearLabel };
  }

  const matchedTradeIds = new Set();
  for (const lot of lotMatches) {
    if (!lot.exitedAt) continue;
    if (lot.tradeId) matchedTradeIds.add(lot.tradeId.toString());
    const { dayKey, dayLabel, weekKey, weekLabel, monthKey, monthLabel, yearKey, yearLabel } = getKeys(lot.exitedAt);
    addToMap(dailyMap, dayKey, dayLabel, lot.grossPnlPaise);
    addToMap(weeklyMap, weekKey, weekLabel, lot.grossPnlPaise);
    addToMap(monthlyMap, monthKey, monthLabel, lot.grossPnlPaise);
    addToMap(yearlyMap, yearKey, yearLabel, lot.grossPnlPaise);
  }

  // Include manual closed trades or trades without lot matches
  for (const t of trades) {
    if (!matchedTradeIds.has(t._id.toString())) {
      const exitDate = t.exitedAt || t.enteredAt;
      if (!exitDate) continue;
      const { dayKey, dayLabel, weekKey, weekLabel, monthKey, monthLabel, yearKey, yearLabel } = getKeys(exitDate);
      addToMap(dailyMap, dayKey, dayLabel, t.grossPnlPaise || 0);
      addToMap(weeklyMap, weekKey, weekLabel, t.grossPnlPaise || 0);
      addToMap(monthlyMap, monthKey, monthLabel, t.grossPnlPaise || 0);
      addToMap(yearlyMap, yearKey, yearLabel, t.grossPnlPaise || 0);
    }
  }

  const dailyPnl = Array.from(dailyMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  const weeklyPnl = Array.from(weeklyMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  const monthlyPnl = Array.from(monthlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  const yearlyPnl = Array.from(yearlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  // 3. Strategy-Wise Breakdown
  const strategyMap = new Map();
  for (const t of trades) {
    const stratName = t.strategyId?.name || 'Untagged';
    const stratId = t.strategyId?._id ? t.strategyId._id.toString() : 'untagged';

    if (!strategyMap.has(stratId)) {
      strategyMap.set(stratId, {
        id: stratId,
        name: stratName,
        totalTrades: 0,
        winCount: 0,
        lossCount: 0,
        netPnlPaise: 0,
      });
    }

    const s = strategyMap.get(stratId);
    s.totalTrades++;
    s.netPnlPaise += t.netPnlPaise || 0;
    if ((t.netPnlPaise || 0) > 0) s.winCount++;
    else if ((t.netPnlPaise || 0) < 0) s.lossCount++;
  }

  const strategyBreakdown = Array.from(strategyMap.values()).map((s) => ({
    ...s,
    winRate:
      s.totalTrades > 0
        ? roundHalfAwayFromZero((s.winCount / s.totalTrades) * 100)
        : 0,
  }));

  // 4. Behavioral & Psychology Tag Breakdown
  const tagMap = new Map();
  for (const t of trades) {
    if (t.tags && t.tags.length > 0) {
      for (const tag of t.tags) {
        if (!tagMap.has(tag)) {
          tagMap.set(tag, {
            tag,
            count: 0,
            winCount: 0,
            lossCount: 0,
            netPnlPaise: 0,
          });
        }
        const item = tagMap.get(tag);
        item.count++;
        item.netPnlPaise += t.netPnlPaise || 0;
        if ((t.netPnlPaise || 0) > 0) item.winCount++;
        else if ((t.netPnlPaise || 0) < 0) item.lossCount++;
      }
    }
  }

  const tagBreakdown = Array.from(tagMap.values()).map((tb) => ({
    ...tb,
    winRate:
      tb.count > 0 ? roundHalfAwayFromZero((tb.winCount / tb.count) * 100) : 0,
  }));

  return {
    overview: {
      totalTrades: totalClosedTrades,
      winRate,
      profitFactor,
      avgWinPaise,
      avgLossPaise,
      maxDrawdownPaise,
      expectancyPaise,
      totalGrossPnlPaise,
      totalChargesPaise,
      totalNetPnlPaise,
    },
    cumulativePnl: cumulativePnlTimeline,
    dailyPnl,
    weeklyPnl,
    monthlyPnl,
    yearlyPnl,
    strategyBreakdown,
    tagBreakdown,
  };
}
