import { roundHalfAwayFromZero } from './utils/rounding.js';

/**
 * Converts a UTC Date to IST (UTC+5:30) date parts
 * @param {Date|string} date
 * @returns {{ dateStr: string, hour: number, minute: number }}
 */
export function getIstDateTime(date) {
  if (!date) return { dateStr: '', hour: 0, minute: 0 };
  const d = new Date(date);
  // IST is UTC + 5h 30m = 330 minutes
  const istOffsetMs = 330 * 60 * 1000;
  const istDate = new Date(d.getTime() + istOffsetMs);
  const iso = istDate.toISOString();
  return {
    dateStr: iso.split('T')[0],
    hour: istDate.getUTCHours(),
    minute: istDate.getUTCMinutes(),
  };
}

/**
 * Computes deterministic behavioral analytics from trade history
 *
 * @param {Array<object>} trades - Array of trade documents sorted chronologically by enteredAt
 * @returns {object} Behavioral metrics and diagnostic flags
 */
export function computeBehavioralMetrics(trades) {
  if (!trades || trades.length === 0) {
    return {
      summary: {
        revengeTradeCount: 0,
        revengePnlPaise: 0,
        overtradingDaysCount: 0,
        stopLossBreachCount: 0,
        ruleComplianceRate: 100,
        currentStreak: { type: 'NONE', count: 0 },
        maxWinStreak: 0,
        maxLossStreak: 0,
        avgWinHoldMinutes: 0,
        avgLossHoldMinutes: 0,
      },
      revengeTrades: [],
      overtradingDays: [],
      stopLossViolations: [],
      streaks: {
        current: { type: 'NONE', count: 0 },
        maxWin: 0,
        maxLoss: 0,
      },
      timeOfDay: [],
      holdingTime: {
        avgWinMinutes: 0,
        avgLossMinutes: 0,
        ratio: 1,
      },
    };
  }

  // Ensure chronological sort
  const sorted = [...trades].sort((a, b) => new Date(a.enteredAt) - new Date(b.enteredAt));

  // 1. Streaks calculation
  let currentStreakType = 'NONE';
  let currentStreakCount = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let tempWin = 0;
  let tempLoss = 0;

  for (const t of sorted) {
    const netPnl = t.netPnlPaise || 0;
    if (netPnl > 0) {
      tempWin++;
      tempLoss = 0;
      if (tempWin > maxWinStreak) maxWinStreak = tempWin;
      if (currentStreakType === 'WIN') {
        currentStreakCount++;
      } else {
        currentStreakType = 'WIN';
        currentStreakCount = 1;
      }
    } else if (netPnl < 0) {
      tempLoss++;
      tempWin = 0;
      if (tempLoss > maxLossStreak) maxLossStreak = tempLoss;
      if (currentStreakType === 'LOSS') {
        currentStreakCount++;
      } else {
        currentStreakType = 'LOSS';
        currentStreakCount = 1;
      }
    }
  }

  // 2. Revenge Trading Analysis
  // Condition: Previous closed trade was a loss, and new trade is entered within 15 minutes of exit
  const revengeTrades = [];
  let revengePnlPaise = 0;

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];

    if (prev.netPnlPaise < 0 && prev.exitedAt && curr.enteredAt) {
      const exitTime = new Date(prev.exitedAt).getTime();
      const enterTime = new Date(curr.enteredAt).getTime();
      const diffMinutes = (enterTime - exitTime) / (1000 * 60);

      // Entered between -1m (buffer for same-min fills) and 15m after loss exit
      if (diffMinutes >= -1 && diffMinutes <= 15) {
        revengeTrades.push({
          tradeId: curr._id,
          symbol: curr.rawSymbol || curr.symbol,
          enteredAt: curr.enteredAt,
          minutesAfterLoss: Math.max(0, Math.round(diffMinutes)),
          culpritLossPaise: prev.netPnlPaise,
          culpritSymbol: prev.rawSymbol || prev.symbol,
          netPnlPaise: curr.netPnlPaise || 0,
          isRepeatLoss: (curr.netPnlPaise || 0) < 0,
        });
        revengePnlPaise += curr.netPnlPaise || 0;
      }
    }
  }

  // 3. Overtrading Days Analysis
  const dayBuckets = {};
  for (const t of sorted) {
    const { dateStr } = getIstDateTime(t.enteredAt);
    if (!dateStr) continue;
    if (!dayBuckets[dateStr]) {
      dayBuckets[dateStr] = { date: dateStr, count: 0, netPnlPaise: 0, trades: [] };
    }
    dayBuckets[dateStr].count++;
    dayBuckets[dateStr].netPnlPaise += t.netPnlPaise || 0;
    dayBuckets[dateStr].trades.push(t);
  }

  const activeDays = Object.values(dayBuckets);
  const totalActiveDays = activeDays.length;
  const avgTradesPerDay =
    totalActiveDays > 0 ? sorted.length / totalActiveDays : 0;
  // Threshold: > 2x average or > 5 trades on an active day
  const overtradingThreshold = Math.max(5, Math.ceil(avgTradesPerDay * 1.8));

  const overtradingDays = activeDays
    .filter((d) => d.count >= overtradingThreshold && d.count >= 4)
    .sort((a, b) => b.count - a.count);

  // 4. Stop-Loss & Plan Discipline Breaches
  const stopLossViolations = [];
  let tradesWithPlanCount = 0;
  let plannedTradesCompliant = 0;

  for (const t of sorted) {
    if (t.stopLossPaise && t.avgExitPaise && t.status === 'CLOSED') {
      tradesWithPlanCount++;
      let violated = false;
      let slippagePaise = 0;

      if (t.direction === 'LONG' && t.avgExitPaise < t.stopLossPaise) {
        violated = true;
        slippagePaise = (t.stopLossPaise - t.avgExitPaise) * (t.exitQty || t.entryQty);
      } else if (t.direction === 'SHORT' && t.avgExitPaise > t.stopLossPaise) {
        violated = true;
        slippagePaise = (t.avgExitPaise - t.stopLossPaise) * (t.exitQty || t.entryQty);
      }

      if (violated) {
        stopLossViolations.push({
          tradeId: t._id,
          symbol: t.rawSymbol || t.symbol,
          direction: t.direction,
          plannedStopLossPaise: t.stopLossPaise,
          actualExitPaise: t.avgExitPaise,
          excessLossPaise: slippagePaise,
          netPnlPaise: t.netPnlPaise,
          tradePlan: t.tradePlan || '',
        });
      } else {
        plannedTradesCompliant++;
      }
    }
  }

  const ruleComplianceRate =
    tradesWithPlanCount > 0
      ? roundHalfAwayFromZero((plannedTradesCompliant / tradesWithPlanCount) * 100)
      : 100;

  // 5. Holding Time Asymmetry (Winners vs Losers)
  let totalWinMinutes = 0;
  let winTradesCount = 0;
  let totalLossMinutes = 0;
  let lossTradesCount = 0;

  for (const t of sorted) {
    if (t.enteredAt && t.exitedAt && t.status === 'CLOSED') {
      const holdMinutes = (new Date(t.exitedAt) - new Date(t.enteredAt)) / (1000 * 60);
      if (holdMinutes >= 0) {
        if ((t.netPnlPaise || 0) > 0) {
          totalWinMinutes += holdMinutes;
          winTradesCount++;
        } else if ((t.netPnlPaise || 0) < 0) {
          totalLossMinutes += holdMinutes;
          lossTradesCount++;
        }
      }
    }
  }

  const avgWinHoldMinutes =
    winTradesCount > 0 ? roundHalfAwayFromZero(totalWinMinutes / winTradesCount) : 0;
  const avgLossHoldMinutes =
    lossTradesCount > 0 ? roundHalfAwayFromZero(totalLossMinutes / lossTradesCount) : 0;

  // 6. Time of Day Performance (IST)
  const timeWindows = {
    'Morning Opening (09:15-10:15)': { count: 0, wins: 0, netPnlPaise: 0 },
    'Mid-Day Market (10:15-13:30)': { count: 0, wins: 0, netPnlPaise: 0 },
    'Closing Hour (13:30-15:30)': { count: 0, wins: 0, netPnlPaise: 0 },
    'Other / Off-Hours': { count: 0, wins: 0, netPnlPaise: 0 },
  };

  for (const t of sorted) {
    const { hour, minute } = getIstDateTime(t.enteredAt);
    const timeVal = hour * 60 + minute;
    let windowKey = 'Other / Off-Hours';

    if (timeVal >= 555 && timeVal < 615) {
      // 09:15 to 10:15
      windowKey = 'Morning Opening (09:15-10:15)';
    } else if (timeVal >= 615 && timeVal < 810) {
      // 10:15 to 13:30
      windowKey = 'Mid-Day Market (10:15-13:30)';
    } else if (timeVal >= 810 && timeVal <= 930) {
      // 13:30 to 15:30
      windowKey = 'Closing Hour (13:30-15:30)';
    }

    const netPnl = t.netPnlPaise || 0;
    timeWindows[windowKey].count++;
    timeWindows[windowKey].netPnlPaise += netPnl;
    if (netPnl > 0) timeWindows[windowKey].wins++;
  }

  const timeOfDayArray = Object.entries(timeWindows)
    .filter(([_, stats]) => stats.count > 0)
    .map(([windowName, stats]) => ({
      window: windowName,
      tradesCount: stats.count,
      winRate: roundHalfAwayFromZero((stats.wins / stats.count) * 100),
      netPnlPaise: stats.netPnlPaise,
    }));

  return {
    summary: {
      revengeTradeCount: revengeTrades.length,
      revengePnlPaise,
      overtradingDaysCount: overtradingDays.length,
      stopLossBreachCount: stopLossViolations.length,
      ruleComplianceRate,
      currentStreak: { type: currentStreakType, count: currentStreakCount },
      maxWinStreak,
      maxLossStreak,
      avgWinHoldMinutes,
      avgLossHoldMinutes,
    },
    revengeTrades,
    overtradingDays: overtradingDays.map((d) => ({
      date: d.date,
      count: d.count,
      netPnlPaise: d.netPnlPaise,
    })),
    stopLossViolations,
    streaks: {
      current: { type: currentStreakType, count: currentStreakCount },
      maxWin: maxWinStreak,
      maxLoss: maxLossStreak,
    },
    timeOfDay: timeOfDayArray,
    holdingTime: {
      avgWinMinutes: avgWinHoldMinutes,
      avgLossMinutes: avgLossHoldMinutes,
      ratio: avgWinHoldMinutes > 0 ? parseFloat((avgLossHoldMinutes / avgWinHoldMinutes).toFixed(2)) : 0,
    },
  };
}
