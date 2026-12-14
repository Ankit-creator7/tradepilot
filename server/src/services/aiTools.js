import Trade from '../models/Trade.js';
import { getUserAnalyticsService } from './analyticsService.js';
import { computeBehavioralMetrics } from './behavioralService.js';
import { getUserMultiLegGroupsService } from './multiLegService.js';
import { roundHalfAwayFromZero } from './utils/rounding.js';

/**
 * Deterministic Tool 1: get_performance_summary
 * Computes exact financial metrics for a user with optional symbol, strategy, or date filtering.
 */
export async function getPerformanceSummaryTool(userId, options = {}) {
  const query = { userId, status: 'CLOSED' };

  if (options.symbol) {
    query.symbol = options.symbol.toUpperCase();
  }
  if (options.strategyId) {
    query.strategyId = options.strategyId;
  }
  if (options.startDate || options.endDate) {
    query.enteredAt = {};
    if (options.startDate) query.enteredAt.$gte = new Date(options.startDate);
    if (options.endDate) query.enteredAt.$lte = new Date(options.endDate);
  }

  const trades = await Trade.find(query).sort({ enteredAt: 1 }).lean();

  if (!trades.length) {
    return {
      tradeCount: 0,
      winRate: 0,
      profitFactor: 0,
      netPnlPaise: 0,
      grossPnlPaise: 0,
      chargesPaise: 0,
      avgWinPaise: 0,
      avgLossPaise: 0,
      maxDrawdownPaise: 0,
      expectancyPaise: 0,
    };
  }

  let wins = 0;
  let losses = 0;
  let sumWinPaise = 0;
  let sumLossPaise = 0;
  let totalGrossPaise = 0;
  let totalChargesPaise = 0;
  let totalNetPaise = 0;
  let runningEquity = 0;
  let peakEquity = 0;
  let maxDrawdownPaise = 0;

  for (const t of trades) {
    const net = t.netPnlPaise || 0;
    const gross = t.grossPnlPaise || 0;
    const charges = t.chargesPaise || 0;

    totalGrossPaise += gross;
    totalChargesPaise += charges;
    totalNetPaise += net;

    if (net > 0) {
      wins++;
      sumWinPaise += net;
    } else if (net < 0) {
      losses++;
      sumLossPaise += Math.abs(net);
    }

    runningEquity += net;
    if (runningEquity > peakEquity) peakEquity = runningEquity;
    const dd = peakEquity - runningEquity;
    if (dd > maxDrawdownPaise) maxDrawdownPaise = dd;
  }

  const winRate = roundHalfAwayFromZero((wins / trades.length) * 100);
  const profitFactor =
    sumLossPaise > 0
      ? parseFloat((sumWinPaise / sumLossPaise).toFixed(2))
      : sumWinPaise > 0
      ? 99.99
      : 0;
  const avgWinPaise = wins > 0 ? roundHalfAwayFromZero(sumWinPaise / wins) : 0;
  const avgLossPaise = losses > 0 ? roundHalfAwayFromZero(sumLossPaise / losses) : 0;
  const expectancyPaise = roundHalfAwayFromZero(
    (wins / trades.length) * avgWinPaise - (losses / trades.length) * avgLossPaise,
  );

  return {
    tradeCount: trades.length,
    winningTrades: wins,
    losingTrades: losses,
    winRate,
    profitFactor,
    netPnlPaise: totalNetPaise,
    grossPnlPaise: totalGrossPaise,
    chargesPaise: totalChargesPaise,
    avgWinPaise,
    avgLossPaise,
    maxDrawdownPaise,
    expectancyPaise,
  };
}

/**
 * Deterministic Tool 2: get_trades
 * Queries matching trades with specific filters
 */
export async function getTradesTool(userId, filters = {}) {
  const query = { userId };

  if (filters.status) {
    query.status = filters.status.toUpperCase();
  }
  if (filters.symbol) {
    query.symbol = filters.symbol.toUpperCase();
  }
  if (filters.segment) {
    query.segment = filters.segment.toUpperCase();
  }
  if (filters.direction) {
    query.direction = filters.direction.toUpperCase();
  }
  if (filters.outcome === 'WIN') {
    query.netPnlPaise = { $gt: 0 };
  } else if (filters.outcome === 'LOSS') {
    query.netPnlPaise = { $lt: 0 };
  }
  if (filters.tag) {
    query.tags = filters.tag;
  }
  if (filters.startDate || filters.endDate) {
    query.enteredAt = {};
    if (filters.startDate) query.enteredAt.$gte = new Date(filters.startDate);
    if (filters.endDate) query.enteredAt.$lte = new Date(filters.endDate);
  }

  const limit = Math.min(filters.limit || 20, 100);
  const trades = await Trade.find(query)
    .sort({ enteredAt: -1 })
    .limit(limit)
    .lean();

  return trades.map((t) => ({
    id: t._id,
    symbol: t.rawSymbol || t.symbol,
    direction: t.direction,
    segment: t.segment,
    quantity: t.entryQty,
    avgEntryPaise: t.avgEntryPaise,
    avgExitPaise: t.avgExitPaise,
    netPnlPaise: t.netPnlPaise,
    chargesPaise: t.chargesPaise,
    status: t.status,
    tradePlan: t.tradePlan,
    stopLossPaise: t.stopLossPaise,
    targetPaise: t.targetPaise,
    tags: t.tags || [],
    notes: t.notes || '',
    enteredAt: t.enteredAt,
    exitedAt: t.exitedAt,
  }));
}

/**
 * Deterministic Tool 3: get_behavioral_metrics
 * Runs behavioral heuristics over user trades
 */
export async function getBehavioralMetricsTool(userId, options = {}) {
  const query = { userId };
  if (options.startDate || options.endDate) {
    query.enteredAt = {};
    if (options.startDate) query.enteredAt.$gte = new Date(options.startDate);
    if (options.endDate) query.enteredAt.$lte = new Date(options.endDate);
  }

  const trades = await Trade.find(query).sort({ enteredAt: 1 }).lean();
  return computeBehavioralMetrics(trades);
}

/**
 * Deterministic Tool 4: generate_review_data
 * Compiles a rich structured dataset for weekly or monthly review
 */
export async function generateReviewDataTool(userId, period = 'weekly') {
  const now = new Date();
  let startDate = new Date();

  if (period === 'weekly') {
    startDate.setDate(now.getDate() - 7);
  } else if (period === 'monthly') {
    startDate.setDate(now.getDate() - 30);
  } else {
    // all time
    startDate = new Date(0);
  }

  const trades = await Trade.find({
    userId,
    status: 'CLOSED',
    enteredAt: { $gte: startDate },
  })
    .sort({ enteredAt: 1 })
    .lean();

  const performance = await getPerformanceSummaryTool(userId, {
    startDate: startDate.toISOString(),
  });
  const behavioral = computeBehavioralMetrics(trades);

  // Top 3 winners and Top 3 losers
  const sortedByPnl = [...trades].sort((a, b) => (b.netPnlPaise || 0) - (a.netPnlPaise || 0));
  const topWinners = sortedByPnl
    .filter((t) => (t.netPnlPaise || 0) > 0)
    .slice(0, 3)
    .map((t) => ({
      symbol: t.rawSymbol || t.symbol,
      netPnlPaise: t.netPnlPaise,
      tradePlan: t.tradePlan,
      tags: t.tags || [],
      enteredAt: t.enteredAt,
    }));

  const topLosers = sortedByPnl
    .filter((t) => (t.netPnlPaise || 0) < 0)
    .reverse()
    .slice(0, 3)
    .map((t) => ({
      symbol: t.rawSymbol || t.symbol,
      netPnlPaise: t.netPnlPaise,
      tradePlan: t.tradePlan,
      tags: t.tags || [],
      stopLossPaise: t.stopLossPaise,
      avgExitPaise: t.avgExitPaise,
      enteredAt: t.enteredAt,
    }));

  // Playbook / Setup breakdown
  const tagStats = {};
  for (const t of trades) {
    const tags = t.tags && t.tags.length > 0 ? t.tags : ['Untagged'];
    for (const tag of tags) {
      if (!tagStats[tag]) {
        tagStats[tag] = { count: 0, wins: 0, netPnlPaise: 0 };
      }
      tagStats[tag].count++;
      tagStats[tag].netPnlPaise += t.netPnlPaise || 0;
      if ((t.netPnlPaise || 0) > 0) tagStats[tag].wins++;
    }
  }

  const playbookBreakdown = Object.entries(tagStats).map(([name, s]) => ({
    name,
    trades: s.count,
    winRate: roundHalfAwayFromZero((s.wins / s.count) * 100),
    netPnlPaise: s.netPnlPaise,
  }));

  return {
    period,
    startDate: startDate.toISOString(),
    endDate: now.toISOString(),
    performance,
    behavioral,
    topWinners,
    topLosers,
    playbookBreakdown,
  };
}

/**
 * Deterministic Tool 5: get_multi_leg_strategies
 * Returns detected multi-leg option structures (Straddles, Strangles, Iron Condors, Spreads)
 */
export async function getMultiLegStrategiesTool(userId, options = {}) {
  const summary = await getUserMultiLegGroupsService(userId);
  if (options.strategyType) {
    const filtered = summary.groups.filter(
      (g) =>
        g.strategyType === options.strategyType.toUpperCase() ||
        g.strategyLabel.toLowerCase().includes(options.strategyType.toLowerCase()),
    );
    return {
      ...summary,
      groups: filtered,
      filteredCount: filtered.length,
    };
  }
  return summary;
}
