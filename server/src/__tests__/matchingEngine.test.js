import { describe, it, expect } from 'vitest';
import { walkPositionStream } from '../services/matchingService.js';
import { calculateExecutionCharges } from '../services/charges/chargesEngine.js';

describe('Charges Engine (Indian F&O regulatory rules)', () => {
  it('charges STT only on SELL side for Options rounded to nearest rupee', () => {
    // 65 qty @ ₹111.95 (11195 paise) = ₹7,276.75 turnover
    // March 2026 rates (pre-April): 0.10% STT = ₹7.276 -> rounds to ₹7 (700 paise)
    const sellCharges = calculateExecutionCharges({
      segment: 'PE',
      side: 'SELL',
      quantity: 65,
      priceInPaise: 11195,
      executedAt: new Date('2026-03-02'),
    });

    expect(sellCharges.sttPaise).toBe(700); // ₹7

    const buyCharges = calculateExecutionCharges({
      segment: 'PE',
      side: 'BUY',
      quantity: 65,
      priceInPaise: 10305,
      executedAt: new Date('2026-03-02'),
    });

    // Buy side options have NO STT
    expect(buyCharges.sttPaise).toBe(0);
    // Buy side options have Stamp Duty
    expect(buyCharges.stampDutyPaise).toBeGreaterThan(0);
  });

  it('caps brokerage at ₹20 (2000 paise) per order', () => {
    const charges = calculateExecutionCharges({
      segment: 'PE',
      side: 'SELL',
      quantity: 1300,
      priceInPaise: 50000, // large turnover ₹6,50,000
      executedAt: new Date('2026-03-02'),
    });

    expect(charges.brokeragePaise).toBe(2000); // Capped at ₹20
  });

  it('calculates 18% GST on (Brokerage + Txn + SEBI)', () => {
    const charges = calculateExecutionCharges({
      segment: 'CE',
      side: 'BUY',
      quantity: 65,
      priceInPaise: 10000, // ₹6,500
      executedAt: new Date('2026-03-02'),
    });

    const expectedTaxable = charges.brokeragePaise + charges.exchangeTxnPaise + charges.sebiPaise;
    const expectedGst = Math.round((expectedTaxable * 18) / 100);
    expect(charges.gstPaise).toBe(expectedGst);
  });
});

describe('Position Walk Matching Engine (FIFO & Lot Pairing)', () => {
  const userId = '507f1f77bcf86cd799439011';

  it('matches a simple LONG trade (BUY -> SELL) with exact lot gross P&L', () => {
    const fills = [
      {
        _id: 'fill-1',
        userId,
        symbol: 'NIFTY',
        rawSymbol: 'NIFTY 02 MAR 26 24850 Put',
        exchange: 'NFO',
        segment: 'PE',
        expiry: new Date('2026-03-02'),
        strike: 2485000,
        side: 'BUY',
        quantity: 65,
        priceInPaise: 10305, // 103.05
        executedAt: new Date('2026-03-02T09:30:00Z'),
      },
      {
        _id: 'fill-2',
        userId,
        symbol: 'NIFTY',
        rawSymbol: 'NIFTY 02 MAR 26 24850 Put',
        exchange: 'NFO',
        segment: 'PE',
        expiry: new Date('2026-03-02'),
        strike: 2485000,
        side: 'SELL',
        quantity: 65,
        priceInPaise: 11195, // 111.95
        executedAt: new Date('2026-03-02T10:15:00Z'),
      },
    ];

    const trades = walkPositionStream(fills);
    expect(trades).toHaveLength(1);

    const trade = trades[0];
    expect(trade.status).toBe('CLOSED');
    expect(trade.direction).toBe('LONG');
    expect(trade.openQty).toBe(0);
    expect(trade.exitQty).toBe(65);

    // Exact Groww P&L check: (111.95 - 103.05) * 65 = 8.90 * 65 = 578.50 -> 57850 paise!
    expect(trade.grossPnlPaise).toBe(57850);
    expect(trade.lotMatches).toHaveLength(1);
    expect(trade.lotMatches[0].grossPnlPaise).toBe(57850);
    expect(trade.lotMatches[0].quantity).toBe(65);
  });

  it('handles partial exits FIFO across multiple entry lots', () => {
    const fills = [
      {
        _id: 'lot-1',
        userId,
        symbol: 'NIFTY',
        rawSymbol: 'NIFTY 10 MAR 26 24600 Put',
        exchange: 'NFO',
        segment: 'PE',
        expiry: new Date('2026-03-10'),
        strike: 2460000,
        side: 'BUY',
        quantity: 65,
        priceInPaise: 21450, // 214.50
        executedAt: new Date('2026-03-05T09:30:00Z'),
      },
      {
        _id: 'lot-2',
        userId,
        symbol: 'NIFTY',
        rawSymbol: 'NIFTY 10 MAR 26 24600 Put',
        exchange: 'NFO',
        segment: 'PE',
        expiry: new Date('2026-03-10'),
        strike: 2460000,
        side: 'BUY',
        quantity: 65,
        priceInPaise: 20075, // 200.75
        executedAt: new Date('2026-03-06T09:30:00Z'),
      },
      {
        _id: 'exit-1',
        userId,
        symbol: 'NIFTY',
        rawSymbol: 'NIFTY 10 MAR 26 24600 Put',
        exchange: 'NFO',
        segment: 'PE',
        expiry: new Date('2026-03-10'),
        strike: 2460000,
        side: 'SELL',
        quantity: 130, // Closes both lots
        priceInPaise: 22000, // 220.00
        executedAt: new Date('2026-03-06T14:30:00Z'),
      },
    ];

    const trades = walkPositionStream(fills);
    expect(trades).toHaveLength(1);

    const trade = trades[0];
    expect(trade.status).toBe('CLOSED');
    expect(trade.entryQty).toBe(130);
    expect(trade.exitQty).toBe(130);
    expect(trade.lotMatches).toHaveLength(2);

    // Lot 1 P&L: (220.00 - 214.50) * 65 = 5.50 * 65 = 357.50 -> 35750 paise
    expect(trade.lotMatches[0].grossPnlPaise).toBe(35750);
    // Lot 2 P&L: (220.00 - 200.75) * 65 = 19.25 * 65 = 1251.25 -> 125125 paise
    expect(trade.lotMatches[1].grossPnlPaise).toBe(125125);

    // Total gross: 35750 + 125125 = 160875 paise
    expect(trade.grossPnlPaise).toBe(160875);
  });
});
