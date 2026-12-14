import Trade from '../models/Trade.js';
import LotMatch from '../models/LotMatch.js';
import Strategy from '../models/Strategy.js';
import { getIstDateTime } from './behavioralService.js';
import {
  hasActiveTradeFilters,
  matchesTradeFilters,
  parseTradeFilterParams,
} from './tradeFilterService.js';
import { roundHalfAwayFromZero } from './utils/rounding.js';

function isWithinRange(dateValue, startMs, endMs) {
  if (startMs === null && endMs === null) return true;
  if (!dateValue) return false;
  const ms = new Date(dateValue).getTime();
  if (Number.isNaN(ms)) return false;
  if (startMs !== null && ms < startMs) return false;
  if (endMs !== null && ms > endMs) return false;
  return true;
}

function getTimeframeKeys(dateObj) {
  const { dateStr } = getIstDateTime(dateObj);
  const [y, m, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, day));

  const dayKey = dateStr;
  const dayLabel = `${day} ${utcDate.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}`;

  // Monday of the week in IST
  const dayOfWeek = utcDate.getUTCDay();
  const diff = day - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
  const monday = new Date(Date.UTC(y, m - 1, diff));
  const weekKey = monday.toISOString().split('T')[0];
  const weekLabel = `Wk ${monday.getUTCDate()} ${monday.toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  })}`;

  // Month
  const monthKey = `${y}-${String(m).padStart(2, '0')}`;
  const monthLabel = utcDate.toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // Year
  const yearKey = `${y}`;
  const yearLabel = `${y}`;

  return { dayKey, dayLabel, weekKey, weekLabel, monthKey, monthLabel, yearKey, yearLabel };
}

function buildCalendarDays(closedTrades) {
  const calMap = new Map();

  for (const t of closedTrades) {
    const realizedAt = t.exitedAt || t.enteredAt;
    if (!realizedAt) continue;
    const { dateStr } = getIstDateTime(realizedAt);
    if (!dateStr) continue;

    if (!calMap.has(dateStr)) {
      calMap.set(dateStr, {
        date: dateStr,
        tradeCount: 0,
        winCount: 0,
        lossCount: 0,
        grossPnlPaise: 0,
        chargesPaise: 0,
        netPnlPaise: 0,
      });
    }

    const day = calMap.get(dateStr);
    const net = t.netPnlPaise || 0;
    day.tradeCount += 1;
    day.grossPnlPaise += t.grossPnlPaise || 0;
    day.chargesPaise += t.chargesPaise || 0;
    day.netPnlPaise += net;
    if (net > 0) day.winCount += 1;
    else if (net < 0) day.lossCount += 1;
  }

  return Array.from(calMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function computeCalendarStreaks(calendarDays) {
  let maxWinDayStreak = 0;
  let tempWin = 0;
  let currentStreak = { type: 'NONE', count: 0 };

  for (const day of calendarDays) {
    if (day.netPnlPaise > 0) {
      tempWin += 1;
      if (tempWin > maxWinDayStreak) maxWinDayStreak = tempWin;
      currentStreak =
        currentStreak.type === 'WIN'
          ? { type: 'WIN', count: currentStreak.count + 1 }
          : { type: 'WIN', count: 1 };
    } else if (day.netPnlPaise < 0) {
      tempWin = 0;
      currentStreak =
        currentStreak.type === 'LOSS'
          ? { type: 'LOSS', count: currentStreak.count + 1 }
          : { type: 'LOSS', count: 1 };
    }
  }

  return {
    activeDays: calendarDays.length,
    maxWinDayStreak,
    currentDayStreak: currentStreak,
  };
}

/**
 * Pure analytics computation over already-fetched closed trades & lot matches.
 * Supports optional startDate/endDate filtering while always returning full-history calendarDays
 * so the LeetCode-style calendar heatmap remains navigable across weeks/months/years.
 */
export function computeAnalyticsFromData({
  allClosedTrades = [],
  lotMatches = [],
  startDate = null,
  endDate = null,
  ...filterParams
} = {}) {
  const parsedFilters = parseTradeFilterParams({ startDate, endDate, ...filterParams });
  const isFiltered = hasActiveTradeFilters(parsedFilters);

  const sortedAll = [...allClosedTrades].sort(
    (a, b) => new Date(a.exitedAt || a.enteredAt) - new Date(b.exitedAt || b.enteredAt),
  );

  const calendarDays = buildCalendarDays(sortedAll);
  const allTimeStreaks = computeCalendarStreaks(calendarDays);

  const trades = isFiltered
    ? sortedAll.filter((t) => matchesTradeFilters(t, parsedFilters))
    : sortedAll;

  const filteredCalendarDays = isFiltered ? buildCalendarDays(trades) : calendarDays;
  const periodStreaks = computeCalendarStreaks(filteredCalendarDays);

  const totalClosedTrades = trades.length;

  if (totalClosedTrades === 0) {
    return {
      overview: {
        totalTrades: 0,
        winCount: 0,
        lossCount: 0,
        winRate: 0,
        profitFactor: 0,
        avgWinPaise: 0,
        avgLossPaise: 0,
        maxDrawdownPaise: 0,
        expectancyPaise: 0,
        totalGrossPnlPaise: 0,
        totalChargesPaise: 0,
        totalNetPnlPaise: 0,
        activeDays: 0,
        maxWinDayStreak: 0,
        currentDayStreak: { type: 'NONE', count: 0 },
      },
      cumulativePnl: [],
      dailyPnl: [],
      weeklyPnl: [],
      monthlyPnl: [],
      yearlyPnl: [],
      calendarDays,
      calendarSummary: allTimeStreaks,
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

    const realizedDate = t.exitedAt || t.enteredAt;
    cumulativePnlTimeline.push({
      date: realizedDate ? getIstDateTime(realizedDate).dateStr : '',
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

  const expectancyPaise = roundHalfAwayFromZero(
    (winningTradesCount / totalClosedTrades) * avgWinPaise -
      (losingTradesCount / totalClosedTrades) * avgLossPaise,
  );

  // 2. Multi-Timeframe P&L Breakdowns (Daily, Weekly, Monthly, Yearly)
  const dailyMap = new Map();
  const weeklyMap = new Map();
  const monthlyMap = new Map();
  const yearlyMap = new Map();

  function addToMap(map, key, label, grossPaise, netPaise = grossPaise, chargesPaise = 0) {
    if (!map.has(key)) {
      map.set(key, {
        date: label,
        key,
        grossPnlPaise: 0,
        netPnlPaise: 0,
        chargesPaise: 0,
        tradeCount: 0,
      });
    }
    const item = map.get(key);
    item.grossPnlPaise += grossPaise;
    item.netPnlPaise += netPaise;
    item.chargesPaise += chargesPaise;
    item.tradeCount += 1;
  }

  const filteredTradeIds = new Set(trades.map((t) => t._id?.toString()).filter(Boolean));
  const matchedTradeIds = new Set();

  for (const lot of lotMatches) {
    if (!lot.exitedAt) continue;
    const lotTradeId = lot.tradeId ? lot.tradeId.toString() : null;
    if (isFiltered && lotTradeId && !filteredTradeIds.has(lotTradeId)) continue;
    if (isFiltered && !lotTradeId && !isWithinRange(lot.exitedAt, parsedFilters.startMs, parsedFilters.endMs)) continue;
    if (lotTradeId) matchedTradeIds.add(lotTradeId);

    const { dayKey, dayLabel, weekKey, weekLabel, monthKey, monthLabel, yearKey, yearLabel } =
      getTimeframeKeys(lot.exitedAt);
    addToMap(dailyMap, dayKey, dayLabel, lot.grossPnlPaise || 0, lot.grossPnlPaise || 0, 0);
    addToMap(weeklyMap, weekKey, weekLabel, lot.grossPnlPaise || 0, lot.grossPnlPaise || 0, 0);
    addToMap(monthlyMap, monthKey, monthLabel, lot.grossPnlPaise || 0, lot.grossPnlPaise || 0, 0);
    addToMap(yearlyMap, yearKey, yearLabel, lot.grossPnlPaise || 0, lot.grossPnlPaise || 0, 0);
  }

  for (const t of trades) {
    const tid = t._id ? t._id.toString() : '';
    if (!matchedTradeIds.has(tid)) {
      const exitDate = t.exitedAt || t.enteredAt;
      if (!exitDate) continue;
      const { dayKey, dayLabel, weekKey, weekLabel, monthKey, monthLabel, yearKey, yearLabel } =
        getTimeframeKeys(exitDate);
      const gross = t.grossPnlPaise || 0;
      const charges = t.chargesPaise || 0;
      const net = t.netPnlPaise ?? gross - charges;
      addToMap(dailyMap, dayKey, dayLabel, gross, net, charges);
      addToMap(weeklyMap, weekKey, weekLabel, gross, net, charges);
      addToMap(monthlyMap, monthKey, monthLabel, gross, net, charges);
      addToMap(yearlyMap, yearKey, yearLabel, gross, net, charges);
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
      winCount: winningTradesCount,
      lossCount: losingTradesCount,
      winRate,
      profitFactor,
      avgWinPaise,
      avgLossPaise,
      maxDrawdownPaise,
      expectancyPaise,
      totalGrossPnlPaise,
      totalChargesPaise,
      totalNetPnlPaise,
      ...periodStreaks,
    },
    cumulativePnl: cumulativePnlTimeline,
    dailyPnl,
    weeklyPnl,
    monthlyPnl,
    yearlyPnl,
    calendarDays,
    calendarSummary: allTimeStreaks,
    strategyBreakdown,
    tagBreakdown,
  };
}

/**
 * Calculates comprehensive analytics for a user with optional date range filtering.
 *
 * @param {string} userId
 * @param {{ startDate?: string, endDate?: string }} [options]
 * @returns {Promise<object>}
 */
export async function getUserAnalyticsService(userId, options = {}) {
  const allClosedTrades = await Trade.find({ userId, status: 'CLOSED' })
    .populate('strategyId')
    .sort({ enteredAt: 1 })
    .lean();

  const lotMatches = await LotMatch.find({ userId })
    .sort({ exitedAt: 1 })
    .lean();

  return computeAnalyticsFromData({
    allClosedTrades,
    lotMatches,
    ...options,
  });
}
