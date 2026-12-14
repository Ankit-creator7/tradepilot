import { describe, it, expect } from 'vitest';
import { roundHalfAwayFromZero } from '../services/utils/rounding.js';
import { computeAnalyticsFromData } from '../services/analyticsService.js';

describe('Analytics Math & Metrics Formulas', () => {
  it('calculates profit factor correctly', () => {
    const totalWin = 150000; // ₹1,500
    const totalLoss = 75000; // ₹750
    const profitFactor = parseFloat((totalWin / totalLoss).toFixed(2));
    expect(profitFactor).toBe(2.0);
  });

  it('calculates win rate with symmetric commercial rounding', () => {
    const wins = 13;
    const total = 25;
    const winRate = roundHalfAwayFromZero((wins / total) * 100);
    expect(winRate).toBe(52); // 52%
  });

  it('calculates expectancy correctly', () => {
    // 52% win rate, avg win ₹500, 48% loss rate, avg loss ₹300
    const winRate = 0.52;
    const avgWin = 50000;
    const avgLoss = 30000;
    const expectancy = roundHalfAwayFromZero(winRate * avgWin - (1 - winRate) * avgLoss);
    // 0.52 * 50000 = 26000, 0.48 * 30000 = 14400 -> 26000 - 14400 = 11600 (+₹116 per trade)
    expect(expectancy).toBe(11600);
  });

  it('aggregates multi-timeframe date keys (weekly, monthly, yearly)', () => {
    const d = new Date('2024-05-16T10:00:00.000Z');
    // Day
    const dayKey = d.toISOString().split('T')[0];
    expect(dayKey).toBe('2024-05-16');

    // Month
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    expect(monthKey).toBe('2024-05');

    // Year
    const yearKey = `${d.getFullYear()}`;
    expect(yearKey).toBe('2024');
  });

  it('computes manual trade P&L in integer paise accurately', () => {
    const entryPaise = 12550; // ₹125.50
    const exitPaise = 15000; // ₹150.00
    const qty = 50;
    const grossPnl = (exitPaise - entryPaise) * qty; // 24.50 * 50 = ₹1,225 = 122500 paise
    expect(grossPnl).toBe(122500);

    const turnover = (entryPaise + exitPaise) * qty; // (125.5 + 150) * 50 = 1377500 paise
    const charges = Math.round(4000 + turnover * 0.0005);
    const netPnl = grossPnl - charges;
    expect(netPnl).toBeLessThan(grossPnl);
    expect(netPnl).toBeGreaterThan(0);
  });

  it('filters overview by date range while keeping full calendarDays heatmap', () => {
    const sampleTrades = [
      {
        _id: 't1',
        rawSymbol: 'NIFTY 24500 CE',
        grossPnlPaise: 200000,
        chargesPaise: 5000,
        netPnlPaise: 195000,
        enteredAt: new Date('2026-11-10T04:00:00.000Z'),
        exitedAt: new Date('2026-11-10T06:00:00.000Z'),
        tags: ['Followed Plan'],
      },
      {
        _id: 't2',
        rawSymbol: 'BANKNIFTY 51000 PE',
        grossPnlPaise: 100000,
        chargesPaise: 4000,
        netPnlPaise: 96000,
        enteredAt: new Date('2026-12-08T04:00:00.000Z'),
        exitedAt: new Date('2026-12-08T06:00:00.000Z'),
        tags: ['Breakout Setup'],
      },
      {
        _id: 't3',
        rawSymbol: 'NIFTY 24600 PE',
        grossPnlPaise: -50000,
        chargesPaise: 3000,
        netPnlPaise: -53000,
        enteredAt: new Date('2026-12-09T04:00:00.000Z'),
        exitedAt: new Date('2026-12-09T06:00:00.000Z'),
        tags: ['FOMO Entry'],
      },
    ];

    const decOnly = computeAnalyticsFromData({
      allClosedTrades: sampleTrades,
      startDate: '2026-12-01T00:00:00.000+05:30',
      endDate: '2026-12-31T23:59:59.999+05:30',
    });

    expect(decOnly.overview.totalTrades).toBe(2);
    expect(decOnly.overview.winCount).toBe(1);
    expect(decOnly.overview.lossCount).toBe(1);
    expect(decOnly.overview.totalGrossPnlPaise).toBe(50000);
    expect(decOnly.overview.totalChargesPaise).toBe(7000);
    expect(decOnly.overview.totalNetPnlPaise).toBe(43000);
    expect(decOnly.overview.activeDays).toBe(2);

    // Calendar days retain full history across Nov + Dec
    expect(decOnly.calendarDays).toHaveLength(3);
    expect(decOnly.calendarSummary.activeDays).toBe(3);
    expect(decOnly.calendarSummary.maxWinDayStreak).toBe(2);
  });

  it('applies multi-criteria trade filters (symbols, directions, profit range, hold time, qty, tags, notes)', () => {
    const trades = [
      {
        _id: 'a1',
        symbol: 'NIFTY',
        rawSymbol: 'NIFTY 24500 CE',
        direction: 'LONG',
        segment: 'CE',
        status: 'CLOSED',
        entryQty: 100,
        exitQty: 100,
        grossPnlPaise: 250000,
        chargesPaise: 6000,
        netPnlPaise: 244000,
        enteredAt: new Date('2026-12-08T04:00:00.000Z'),
        exitedAt: new Date('2026-12-08T04:45:00.000Z'), // 45 mins
        tags: ['Followed Plan'],
        tradePlan: 'Breakout setup',
      },
      {
        _id: 'a2',
        symbol: 'BANKNIFTY',
        rawSymbol: 'BANKNIFTY 51000 PE',
        direction: 'SHORT',
        segment: 'PE',
        status: 'CLOSED',
        entryQty: 30,
        exitQty: 30,
        grossPnlPaise: -40000,
        chargesPaise: 3000,
        netPnlPaise: -43000,
        enteredAt: new Date('2026-12-09T04:00:00.000Z'),
        exitedAt: new Date('2026-12-09T04:10:00.000Z'), // 10 mins
        tags: ['FOMO Entry'],
        notes: '',
        tradePlan: '',
      },
    ];

    const filtered = computeAnalyticsFromData({
      allClosedTrades: trades,
      symbols: 'NIFTY',
      directions: 'LONG',
      minPnlPaise: 100000,
      minHoldMinutes: 30,
      minQty: 50,
      tags: 'Followed Plan',
      notesFilter: 'WITH_NOTES',
    });

    expect(filtered.overview.totalTrades).toBe(1);
    expect(filtered.overview.totalNetPnlPaise).toBe(244000);
    expect(filtered.calendarDays).toHaveLength(2);
  });
});
