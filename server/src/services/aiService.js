import {
  getPerformanceSummaryTool,
  getTradesTool,
  getBehavioralMetricsTool,
  generateReviewDataTool,
  getMultiLegStrategiesTool,
} from './aiTools.js';

function formatRupees(paise) {
  if (paise === null || paise === undefined) return '₹0.00';
  const isNeg = paise < 0;
  const absRupees = (Math.abs(paise) / 100).toFixed(2);
  return `${isNeg ? '-' : ''}₹${Number(absRupees).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Generates an institutional post-mortem performance review
 *
 * @param {string} userId
 * @param {'weekly'|'monthly'|'all'} period
 * @returns {Promise<object>}
 */
export async function generatePostMortemReview(userId, period = 'weekly') {
  const data = await generateReviewDataTool(userId, period);
  const { performance, behavioral, topWinners, topLosers, playbookBreakdown } = data;

  const pnlFormatted = formatRupees(performance.netPnlPaise);
  const chargesFormatted = formatRupees(performance.chargesPaise);
  const isNetProfit = (performance.netPnlPaise || 0) >= 0;

  // 1. Executive Summary
  const periodPhrase =
    period === 'weekly'
      ? 'Over the past 7 days'
      : period === 'monthly'
        ? 'Over the past 30 days'
        : 'Across all time';
  const emptyPeriodPhrase =
    period === 'weekly'
      ? 'in the past 7 days'
      : period === 'monthly'
        ? 'in the past 30 days'
        : 'yet';
  const executiveSummary = performance.tradeCount === 0
    ? `No closed trades recorded ${emptyPeriodPhrase}. Log new trades or import your broker executions to generate insights.`
    : `${periodPhrase}, you logged ${performance.tradeCount} closed trades with a ${performance.winRate}% win rate, generating a net result of ${pnlFormatted} and a profit factor of ${performance.profitFactor}. Regulatory charges & brokerage absorbed ${chargesFormatted}. Maximum peak-to-trough drawdown was ${formatRupees(performance.maxDrawdownPaise)}.`;

  // 2. What Went Right
  const whatWentRight = [];
  if (performance.winRate >= 50) {
    whatWentRight.push({
      title: 'Positive Win Rate Edge',
      detail: `Maintained a strong ${performance.winRate}% win rate (${performance.winningTrades} wins out of ${performance.tradeCount} closed positions).`,
    });
  }

  const profitablePlaybooks = playbookBreakdown.filter((p) => (p.netPnlPaise || 0) > 0);
  if (profitablePlaybooks.length > 0) {
    const best = profitablePlaybooks.sort((a, b) => b.netPnlPaise - a.netPnlPaise)[0];
    whatWentRight.push({
      title: `High-Edge Playbook: ${best.name}`,
      detail: `Your "${best.name}" setup delivered ${formatRupees(best.netPnlPaise)} across ${best.trades} trades (${best.winRate}% win rate).`,
    });
  }

  if (topWinners.length > 0) {
    const bestTrade = topWinners[0];
    whatWentRight.push({
      title: `Best Execution: ${bestTrade.symbol}`,
      detail: `Locked in ${formatRupees(bestTrade.netPnlPaise)}. ${bestTrade.tradePlan ? `Thesis followed: "${bestTrade.tradePlan}"` : 'Executed with solid risk-reward.'}`,
    });
  }

  if (behavioral.streaks.maxWin >= 2) {
    whatWentRight.push({
      title: `Win Streak Momentum`,
      detail: `Achieved a streak of ${behavioral.streaks.maxWin} consecutive winning trades.`,
    });
  }

  if (behavioral.summary.ruleComplianceRate >= 80) {
    whatWentRight.push({
      title: 'High Plan & Stop-Loss Discipline',
      detail: `${behavioral.summary.ruleComplianceRate}% of your planned trades respected the pre-trade stop loss level.`,
    });
  }

  if (whatWentRight.length === 0) {
    whatWentRight.push({
      title: 'Risk Identification',
      detail: 'Accurately logging trade outcomes creates the necessary baseline to eliminate unforced errors.',
    });
  }

  // 3. What Went Wrong
  const whatWentWrong = [];

  if (behavioral.summary.revengeTradeCount > 0) {
    whatWentWrong.push({
      title: `Revenge Trading Leaks (${behavioral.summary.revengeTradeCount} Incidents)`,
      severity: 'HIGH',
      detail: `You entered ${behavioral.summary.revengeTradeCount} positions within 15 minutes of taking a loss, resulting in a net drain of ${formatRupees(behavioral.summary.revengePnlPaise)}. This points to emotional haste to recover capital.`,
    });
  }

  if (behavioral.summary.stopLossBreachCount > 0) {
    const totalExcessLoss = behavioral.stopLossViolations.reduce(
      (sum, v) => sum + (v.excessLossPaise || 0),
      0,
    );
    whatWentWrong.push({
      title: `Stop-Loss Violations (${behavioral.summary.stopLossBreachCount} Trades)`,
      severity: 'HIGH',
      detail: `Exited past your planned stop-loss level, allowing losses to slide by an additional ${formatRupees(totalExcessLoss)} in unnecessary slippage.`,
    });
  }

  if (behavioral.holdingTime.ratio > 1.5) {
    whatWentWrong.push({
      title: 'Asymmetric Holding Time (Holding Losers)',
      severity: 'MEDIUM',
      detail: `You held losing positions for an average of ${behavioral.holdingTime.avgLossMinutes} minutes vs only ${behavioral.holdingTime.avgWinMinutes} minutes for winners. This indicates cutting winners prematurely while nursing losers in hope.`,
    });
  }

  if (behavioral.overtradingDays.length > 0) {
    const worstDay = behavioral.overtradingDays[0];
    whatWentWrong.push({
      title: `Overtrading Concentration (${worstDay.date})`,
      severity: 'MEDIUM',
      detail: `Logged ${worstDay.count} trades in a single session with a net outcome of ${formatRupees(worstDay.netPnlPaise)}. High frequency degrades setup quality.`,
    });
  }

  if (topLosers.length > 0) {
    const worstTrade = topLosers[0];
    whatWentWrong.push({
      title: `Worst Drawdown Trade: ${worstTrade.symbol}`,
      severity: 'MEDIUM',
      detail: `Suffered a single-trade loss of ${formatRupees(worstTrade.netPnlPaise)}. ${worstTrade.stopLossPaise ? 'Exited below predefined risk parameters.' : 'No strict stop loss was enforced.'}`,
    });
  }

  if (whatWentWrong.length === 0) {
    whatWentWrong.push({
      title: 'Transaction Fee Drag',
      detail: `Brokerage and regulatory charges absorbed ${chargesFormatted}. Ensure high-conviction entries to justify turnover costs.`,
    });
  }

  // 4. Three Actionable Behavioral Rules
  const actionableRules = [];
  if (behavioral.summary.revengeTradeCount > 0) {
    actionableRules.push(
      'Enforce a strict 20-minute mandatory screen timeout immediately after any trade loss before entering the next setup.',
    );
  } else {
    actionableRules.push('Cap daily trading to a maximum of 3 high-conviction A+ setups per session.');
  }

  if (behavioral.summary.stopLossBreachCount > 0) {
    actionableRules.push(
      'Automate your stop-loss order directly in the broker terminal at fill execution; never manually negotiate stop levels.',
    );
  } else {
    actionableRules.push(
      'Always trail stops to breakeven once price achieves a 1:1.5 Risk-to-Reward ratio.',
    );
  }

  if (behavioral.holdingTime.ratio > 1.2) {
    actionableRules.push(
      'Do not cut winners before your planned target level unless a structural market invalidation occurs.',
    );
  } else {
    actionableRules.push(
      'Review your trade plan and thesis before 09:15 AM IST to avoid impulse opening-bell entries.',
    );
  }

  return {
    period,
    generatedAt: new Date().toISOString(),
    executiveSummary,
    metrics: {
      totalTrades: performance.tradeCount,
      winRate: performance.winRate,
      profitFactor: performance.profitFactor,
      netPnlPaise: performance.netPnlPaise,
      netPnlFormatted: pnlFormatted,
      chargesPaise: performance.chargesPaise,
      chargesFormatted,
      maxDrawdownPaise: performance.maxDrawdownPaise,
      maxDrawdownFormatted: formatRupees(performance.maxDrawdownPaise),
      expectancyPaise: performance.expectancyPaise,
      expectancyFormatted: formatRupees(performance.expectancyPaise),
      isNetProfit,
    },
    whatWentRight,
    whatWentWrong,
    actionableRules,
    behavioralSummary: behavioral.summary,
    playbookBreakdown,
  };
}

/**
 * Processes a natural language query against the user's trade database
 *
 * @param {string} userId
 * @param {string} prompt
 * @returns {Promise<object>}
 */
export async function queryTradeDatabase(userId, prompt = '') {
  const p = prompt.trim().toLowerCase();

  // 1. Multi-leg Strategy Query (Straddle, Strangle, Iron Condor, Spreads)
  if (
    p.includes('multi-leg') ||
    p.includes('multi leg') ||
    p.includes('straddle') ||
    p.includes('strangle') ||
    p.includes('condor') ||
    p.includes('butterfly') ||
    p.includes('spread')
  ) {
    const ml = await getMultiLegStrategiesTool(userId);

    if (!ml || ml.totalGroups === 0) {
      return {
        query: prompt,
        toolCalled: 'get_multi_leg_strategies',
        answer:
          'No multi-leg option structures (Straddles, Strangles, Iron Condors, or Spreads) have been detected yet. Import multi-leg executions or log option legs with matching expiries.',
        data: ml,
      };
    }

    let answer = `### Multi-Leg Options Strategy Breakdown\n`;
    answer += `* **Detected Structures:** ${ml.totalGroups} (${ml.closedCount} Closed)\n`;
    answer += `* **Strategy Win Rate:** **${ml.winRate}%**\n`;
    answer += `* **Combined Net P&L:** **${formatRupees(ml.totalNetPnlPaise)}** (Charges: ${formatRupees(ml.totalChargesPaise)})\n\n`;
    answer += `**By Strategy Structure:**\n`;
    ml.byStrategyType.forEach((s) => {
      answer += `- **${s.strategyLabel}** (${s.count}x): Net P&L **${formatRupees(s.netPnlPaise)}** | Win Rate: ${s.winRate}%\n`;
    });

    return {
      query: prompt,
      toolCalled: 'get_multi_leg_strategies',
      answer,
      data: ml,
    };
  }

  // 2. Symbol Query (e.g., NIFTY, BANKNIFTY, FINNIFTY)
  const symbolMatch = p.match(/\b(nifty|banknifty|finnifty|midcpnifty|sensex)\b/i);
  if (symbolMatch) {
    const symbol = symbolMatch[1].toUpperCase();
    const stats = await getPerformanceSummaryTool(userId, { symbol });
    const trades = await getTradesTool(userId, { symbol, limit: 5 });

    if (stats.tradeCount === 0) {
      return {
        query: prompt,
        toolCalled: 'get_performance_summary',
        answer: `You have no closed trades recorded for **${symbol}** in your journal yet.`,
        data: { stats, trades: [] },
      };
    }

    const answer = `### ${symbol} Performance Analysis
* **Trades Executed:** ${stats.tradeCount} (${stats.winningTrades} Wins / ${stats.losingTrades} Losses)
* **Win Rate:** **${stats.winRate}%**
* **Net P&L:** **${formatRupees(stats.netPnlPaise)}** (Gross: ${formatRupees(stats.grossPnlPaise)})
* **Taxes & Charges Paid:** ${formatRupees(stats.chargesPaise)}
* **Profit Factor:** ${stats.profitFactor}
* **Average Win:** ${formatRupees(stats.avgWinPaise)} | **Average Loss:** ${formatRupees(stats.avgLossPaise)}
* **Max Drawdown:** ${formatRupees(stats.maxDrawdownPaise)}

**Recent ${symbol} Trades:**
${trades
  .map(
    (t) =>
      `- **${t.symbol}** (${t.direction}): Net P&L ${formatRupees(t.netPnlPaise)} | Qty: ${t.quantity}${t.tradePlan ? ` | *Plan: "${t.tradePlan}"*` : ''}`,
  )
  .join('\n')}`;

    return {
      query: prompt,
      toolCalled: 'get_performance_summary',
      answer,
      data: { stats, trades },
    };
  }

  // 2. Behavioral / Revenge Trading / Mistakes Query
  if (
    p.includes('revenge') ||
    p.includes('mistake') ||
    p.includes('discipline') ||
    p.includes('wrong') ||
    p.includes('stop loss') ||
    p.includes('rule')
  ) {
    const behavioral = await getBehavioralMetricsTool(userId);
    const summary = behavioral.summary;

    let answer = `### Behavioral Discipline & Error Audit\n\n`;

    if (summary.revengeTradeCount > 0) {
      answer += `🚨 **Revenge Trading Alert:** Detected **${summary.revengeTradeCount}** instances of entering positions within 15 minutes of taking a loss, resulting in **${formatRupees(summary.revengePnlPaise)}** in losses.\n\n`;
      answer += `**Flagged Revenge Trades:**\n`;
      behavioral.revengeTrades.slice(0, 3).forEach((rt) => {
        answer += `- **${rt.symbol}**: Entered ${rt.minutesAfterLoss} mins after a ${formatRupees(rt.culpritLossPaise)} loss on ${rt.culpritSymbol}. Outcome: ${formatRupees(rt.netPnlPaise)}.\n`;
      });
      answer += `\n`;
    } else {
      answer += `✅ **Zero Revenge Trading Detected:** You maintained discipline and did not rush into positions after taking losses.\n\n`;
    }

    if (summary.stopLossBreachCount > 0) {
      answer += `⚠️ **Stop-Loss Slippage:** **${summary.stopLossBreachCount}** trades violated your planned stop loss level. Compliance rate is **${summary.ruleComplianceRate}%**.\n\n`;
    }

    if (behavioral.holdingTime.ratio > 1.3) {
      answer += `⏳ **Holding Time Asymmetry:** Average loss holding time (**${behavioral.holdingTime.avgLossMinutes}m**) exceeds average win holding time (**${behavioral.holdingTime.avgWinMinutes}m**).\n\n`;
    }

    return {
      query: prompt,
      toolCalled: 'get_behavioral_metrics',
      answer,
      data: behavioral,
    };
  }

  // 3. Charges / Tax Breakdown Query
  if (p.includes('charge') || p.includes('tax') || p.includes('brokerage') || p.includes('stt')) {
    const stats = await getPerformanceSummaryTool(userId);
    const answer = `### Regulatory Taxes & Brokerage Breakdown
* **Total Charges Paid:** **${formatRupees(stats.chargesPaise)}**
* **Gross P&L:** ${formatRupees(stats.grossPnlPaise)}
* **Net Realized P&L:** **${formatRupees(stats.netPnlPaise)}**
* **Total Executed Trades:** ${stats.tradeCount}

*Note: Charges include SEBI-mandated STT (0.15% on option sell premium / 0.05% on futures sell), NSE exchange transaction charges, broker order fees (₹20/order), 18% GST, and stamp duty.*`;

    return {
      query: prompt,
      toolCalled: 'get_performance_summary',
      answer,
      data: stats,
    };
  }

  // 4. Worst or Best Trades Query
  if (p.includes('worst') || p.includes('biggest loss') || p.includes('best') || p.includes('biggest win')) {
    const isWorst = p.includes('worst') || p.includes('loss');
    const trades = await getTradesTool(userId, {
      outcome: isWorst ? 'LOSS' : 'WIN',
      limit: 5,
    });

    const sorted = [...trades].sort((a, b) =>
      isWorst
        ? (a.netPnlPaise || 0) - (b.netPnlPaise || 0)
        : (b.netPnlPaise || 0) - (a.netPnlPaise || 0),
    );

    const title = isWorst ? 'Top Drawdown / Worst Losing Trades' : 'Top Performing / Best Winning Trades';
    let answer = `### ${title}\n\n`;
    sorted.slice(0, 5).forEach((t, i) => {
      answer += `${i + 1}. **${t.symbol}** (${t.direction}): **${formatRupees(t.netPnlPaise)}** | Qty: ${t.quantity}\n`;
      if (t.tradePlan) answer += `   - *Plan:* "${t.tradePlan}"\n`;
      if (t.notes) answer += `   - *Notes:* "${t.notes}"\n`;
    });

    return {
      query: prompt,
      toolCalled: 'get_trades',
      answer,
      data: sorted,
    };
  }

  // 5. Default Overall Review & Performance Summary
  const review = await generatePostMortemReview(userId, 'weekly');
  const answer = `### Executive Portfolio Audit (${review.period})
${review.executiveSummary}

#### 🟢 What Went Right:
${review.whatWentRight.map((r) => `- **${r.title}:** ${r.detail}`).join('\n')}

#### 🔴 What Went Wrong / Areas for Improvement:
${review.whatWentWrong.map((r) => `- **${r.title}:** ${r.detail}`).join('\n')}

#### ⚡ Tactical Non-Negotiables for Next Session:
${review.actionableRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}`;

  return {
    query: prompt,
    toolCalled: 'generate_review_data',
    answer,
    data: review,
  };
}
