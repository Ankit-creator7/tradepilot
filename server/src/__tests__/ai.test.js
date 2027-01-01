import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generatePostMortemReview, queryTradeDatabase } from '../services/aiService.js';
import * as aiTools from '../services/aiTools.js';

describe('AI Post-Mortem & Query Services', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('generates structured post-mortem review with strengths, errors, and rules', async () => {
    // Mock review data tool response
    vi.spyOn(aiTools, 'generateReviewDataTool').mockResolvedValue({
      period: 'weekly',
      startDate: '2024-05-09T00:00:00.000Z',
      endDate: '2024-05-16T00:00:00.000Z',
      performance: {
        tradeCount: 10,
        winningTrades: 6,
        losingTrades: 4,
        winRate: 60,
        profitFactor: 1.85,
        netPnlPaise: 450000, // +₹4,500
        grossPnlPaise: 550000,
        chargesPaise: 100000, // ₹1,000
        avgWinPaise: 100000,
        avgLossPaise: 50000,
        maxDrawdownPaise: 80000,
        expectancyPaise: 40000,
      },
      behavioral: {
        summary: {
          revengeTradeCount: 2,
          revengePnlPaise: -150000,
          overtradingDaysCount: 1,
          stopLossBreachCount: 1,
          ruleComplianceRate: 85,
          currentStreak: { type: 'WIN', count: 2 },
          maxWinStreak: 3,
          maxLossStreak: 2,
          avgWinHoldMinutes: 15,
          avgLossHoldMinutes: 35,
        },
        revengeTrades: [
          {
            tradeId: 't2',
            symbol: 'BANKNIFTY48000PE',
            enteredAt: new Date(),
            minutesAfterLoss: 5,
            culpritLossPaise: -80000,
            culpritSymbol: 'NIFTY24500CE',
            netPnlPaise: -70000,
            isRepeatLoss: true,
          },
        ],
        overtradingDays: [{ date: '2024-05-14', count: 6, netPnlPaise: -50000 }],
        stopLossViolations: [
          {
            tradeId: 't5',
            symbol: 'NIFTY24500CE',
            excessLossPaise: 30000,
          },
        ],
        streaks: { current: { type: 'WIN', count: 2 }, maxWin: 3, maxLoss: 2 },
        timeOfDay: [],
        holdingTime: { avgWinMinutes: 15, avgLossMinutes: 35, ratio: 2.33 },
      },
      topWinners: [
        {
          symbol: 'NIFTY24500CE',
          netPnlPaise: 250000,
          tradePlan: 'Breakout pullback entry',
          tags: ['Breakout'],
        },
      ],
      topLosers: [
        {
          symbol: 'BANKNIFTY48000PE',
          netPnlPaise: -120000,
          tradePlan: 'Mean reversion',
          stopLossPaise: 15000,
        },
      ],
      playbookBreakdown: [
        { name: 'Breakout', trades: 5, winRate: 80, netPnlPaise: 500000 },
      ],
    });

    const review = await generatePostMortemReview('user123', 'weekly');

    expect(review.period).toBe('weekly');
    expect(review.metrics.totalTrades).toBe(10);
    expect(review.metrics.winRate).toBe(60);
    expect(review.metrics.isNetProfit).toBe(true);

    // Strengths
    expect(review.whatWentRight.length).toBeGreaterThan(0);
    const hasWinRatePraise = review.whatWentRight.some((r) => r.title.includes('Win Rate'));
    expect(hasWinRatePraise).toBe(true);

    // Errors & Leaks
    expect(review.whatWentWrong.length).toBeGreaterThan(0);
    const hasRevengeWarning = review.whatWentWrong.some((r) => r.title.includes('Revenge Trading'));
    expect(hasRevengeWarning).toBe(true);

    // 3 Actionable Rules
    expect(review.actionableRules).toHaveLength(3);
    expect(review.actionableRules[0]).toContain('timeout');
  });

  it('formats all-time executive summary without grammatical awkwardness', async () => {
    vi.spyOn(aiTools, 'generateReviewDataTool').mockResolvedValue({
      period: 'all',
      performance: {
        tradeCount: 35,
        winningTrades: 18,
        losingTrades: 17,
        winRate: 51.4,
        profitFactor: 1.57,
        netPnlPaise: 1085890,
        grossPnlPaise: 1183875,
        chargesPaise: 97985,
        maxDrawdownPaise: 713495,
      },
      behavioral: {
        summary: {
          revengeTradeCount: 0,
          revengePnlPaise: 0,
          overtradingDaysCount: 0,
          stopLossBreachCount: 0,
          ruleComplianceRate: 100,
          currentStreak: { type: 'WIN', count: 1 },
          maxWinStreak: 1,
          maxLossStreak: 1,
        },
        revengeTrades: [],
        overtradingDays: [],
        stopLossViolations: [],
        streaks: { current: { type: 'WIN', count: 1 }, maxWin: 1, maxLoss: 1 },
        timeOfDay: [],
        holdingTime: { avgWinMinutes: 20, avgLossMinutes: 15, ratio: 0.75 },
      },
      topWinners: [],
      topLosers: [],
      playbookBreakdown: [],
    });

    const review = await generatePostMortemReview('user123', 'all');
    expect(review.executiveSummary).toContain('Across all time, you logged 35 closed trades');
    expect(review.executiveSummary).not.toContain('Over the all-time');
  });

  it('routes natural language symbol query deterministically', async () => {
    vi.spyOn(aiTools, 'getPerformanceSummaryTool').mockResolvedValue({
      tradeCount: 4,
      winningTrades: 3,
      losingTrades: 1,
      winRate: 75,
      profitFactor: 3.5,
      netPnlPaise: 250000,
      grossPnlPaise: 290000,
      chargesPaise: 40000,
      avgWinPaise: 100000,
      avgLossPaise: 50000,
      maxDrawdownPaise: 50000,
      expectancyPaise: 62500,
    });

    vi.spyOn(aiTools, 'getTradesTool').mockResolvedValue([
      {
        id: 't1',
        symbol: 'NIFTY24500CE',
        direction: 'LONG',
        quantity: 50,
        netPnlPaise: 150000,
        tradePlan: 'Bull flag breakout',
      },
    ]);

    const result = await queryTradeDatabase('user123', 'How did I perform on NIFTY?');
    expect(result.toolCalled).toBe('get_performance_summary');
    expect(result.answer).toContain('NIFTY Performance Analysis');
    expect(result.answer).toContain('75%');
    expect(result.answer).toContain('₹2,500.00');
  });

  it('routes discipline and revenge query deterministically', async () => {
    vi.spyOn(aiTools, 'getBehavioralMetricsTool').mockResolvedValue({
      summary: {
        revengeTradeCount: 1,
        revengePnlPaise: -50000,
        overtradingDaysCount: 0,
        stopLossBreachCount: 1,
        ruleComplianceRate: 80,
      },
      revengeTrades: [
        {
          tradeId: 't1',
          symbol: 'NIFTY24500CE',
          minutesAfterLoss: 4,
          culpritLossPaise: -40000,
          culpritSymbol: 'BANKNIFTY48000PE',
          netPnlPaise: -50000,
        },
      ],
      stopLossViolations: [{ tradeId: 't2', symbol: 'NIFTY24500PE' }],
      holdingTime: { avgWinMinutes: 10, avgLossMinutes: 25, ratio: 2.5 },
    });

    const result = await queryTradeDatabase('user123', 'Did I make any discipline mistakes or revenge trade?');
    expect(result.toolCalled).toBe('get_behavioral_metrics');
    expect(result.answer).toContain('Revenge Trading Alert');
    expect(result.answer).toContain('Stop-Loss Slippage');
  });

  it('routes charges and tax breakdown query deterministically', async () => {
    vi.spyOn(aiTools, 'getPerformanceSummaryTool').mockResolvedValue({
      tradeCount: 12,
      chargesPaise: 164186, // ₹1,641.86
      grossPnlPaise: 500000,
      netPnlPaise: 335814,
    });

    const result = await queryTradeDatabase('user123', 'How much did I pay in charges and brokerage?');
    expect(result.toolCalled).toBe('get_performance_summary');
    expect(result.answer).toContain('₹1,641.86');
    expect(result.answer).toContain('STT');
  });

  it('routes multi-leg strategy queries deterministically', async () => {
    vi.spyOn(aiTools, 'getMultiLegStrategiesTool').mockResolvedValue({
      totalGroups: 2,
      closedCount: 2,
      winRate: 100,
      totalNetPnlPaise: 950000,
      totalChargesPaise: 42000,
      byStrategyType: [
        {
          strategyType: 'IRON_CONDOR',
          strategyLabel: 'Iron Condor',
          count: 1,
          winRate: 100,
          netPnlPaise: 620000,
        },
        {
          strategyType: 'SHORT_STRADDLE',
          strategyLabel: 'Short Straddle',
          count: 1,
          winRate: 100,
          netPnlPaise: 330000,
        },
      ],
      groups: [],
    });

    const result = await queryTradeDatabase('user123', 'How did my iron condor and straddle strategies perform?');
    expect(result.toolCalled).toBe('get_multi_leg_strategies');
    expect(result.answer).toContain('Multi-Leg Options Strategy Breakdown');
    expect(result.answer).toContain('Iron Condor');
    expect(result.answer).toContain('₹9,500.00');
  });
});
