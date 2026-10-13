import { describe, it, expect } from 'vitest';
import { computeBehavioralMetrics, getIstDateTime } from '../services/behavioralService.js';

describe('Behavioral & Discipline Analytics', () => {
  it('correctly parses IST date and time', () => {
    // 03:45 UTC = 09:15 IST (Market Open)
    const ist = getIstDateTime('2024-05-16T03:45:00.000Z');
    expect(ist.dateStr).toBe('2024-05-16');
    expect(ist.hour).toBe(9);
    expect(ist.minute).toBe(15);
  });

  it('detects revenge trading (new entry within 15 mins after a loss)', () => {
    const trades = [
      {
        _id: 't1',
        rawSymbol: 'NIFTY24500CE',
        netPnlPaise: -250000, // -₹2,500 Loss
        enteredAt: new Date('2024-05-16T04:00:00.000Z'),
        exitedAt: new Date('2024-05-16T04:15:00.000Z'),
        status: 'CLOSED',
      },
      {
        _id: 't2',
        rawSymbol: 'BANKNIFTY48000PE',
        netPnlPaise: -150000, // -₹1,500 Loss
        enteredAt: new Date('2024-05-16T04:22:00.000Z'), // 7 minutes after loss exit!
        exitedAt: new Date('2024-05-16T04:40:00.000Z'),
        status: 'CLOSED',
      },
      {
        _id: 't3',
        rawSymbol: 'NIFTY24500PE',
        netPnlPaise: 300000, // +₹3,000 Win
        enteredAt: new Date('2024-05-16T06:00:00.000Z'), // More than an hour later
        exitedAt: new Date('2024-05-16T06:30:00.000Z'),
        status: 'CLOSED',
      },
    ];

    const result = computeBehavioralMetrics(trades);
    expect(result.summary.revengeTradeCount).toBe(1);
    expect(result.revengeTrades[0].tradeId).toBe('t2');
    expect(result.revengeTrades[0].minutesAfterLoss).toBe(7);
    expect(result.revengeTrades[0].isRepeatLoss).toBe(true);
    expect(result.summary.revengePnlPaise).toBe(-150000);
  });

  it('tracks win and loss streaks accurately', () => {
    const trades = [
      { netPnlPaise: 1000, enteredAt: '2024-05-10T04:00:00Z', status: 'CLOSED' },
      { netPnlPaise: 2000, enteredAt: '2024-05-10T05:00:00Z', status: 'CLOSED' },
      { netPnlPaise: 1500, enteredAt: '2024-05-10T06:00:00Z', status: 'CLOSED' },
      { netPnlPaise: -500, enteredAt: '2024-05-11T04:00:00Z', status: 'CLOSED' },
      { netPnlPaise: -800, enteredAt: '2024-05-11T05:00:00Z', status: 'CLOSED' },
      { netPnlPaise: 4000, enteredAt: '2024-05-12T04:00:00Z', status: 'CLOSED' },
    ];

    const result = computeBehavioralMetrics(trades);
    expect(result.streaks.maxWin).toBe(3);
    expect(result.streaks.maxLoss).toBe(2);
    expect(result.streaks.current.type).toBe('WIN');
    expect(result.streaks.current.count).toBe(1);
  });

  it('identifies planned stop-loss discipline breaches', () => {
    const trades = [
      {
        _id: 't1',
        rawSymbol: 'NIFTY24500CE',
        direction: 'LONG',
        avgExitPaise: 11000, // Exited at ₹110
        stopLossPaise: 13000, // Planned SL was ₹130 (violated!)
        exitQty: 50,
        netPnlPaise: -100000,
        status: 'CLOSED',
        enteredAt: '2024-05-10T04:00:00Z',
      },
      {
        _id: 't2',
        rawSymbol: 'NIFTY24500CE',
        direction: 'LONG',
        avgExitPaise: 13500, // Exited at ₹135
        stopLossPaise: 13000, // Planned SL was ₹130 (respected)
        exitQty: 50,
        netPnlPaise: 25000,
        status: 'CLOSED',
        enteredAt: '2024-05-10T05:00:00Z',
      },
    ];

    const result = computeBehavioralMetrics(trades);
    expect(result.summary.stopLossBreachCount).toBe(1);
    expect(result.stopLossViolations[0].tradeId).toBe('t1');
    expect(result.stopLossViolations[0].excessLossPaise).toBe((13000 - 11000) * 50); // 100,000 paise
    expect(result.summary.ruleComplianceRate).toBe(50); // 1 out of 2 compliant
  });
});
