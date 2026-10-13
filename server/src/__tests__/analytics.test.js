import { describe, it, expect } from 'vitest';
import { roundHalfAwayFromZero } from '../services/utils/rounding.js';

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
});
