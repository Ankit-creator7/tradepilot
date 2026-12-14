import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  detectMultiLegStrategies,
  classifyFourLegCombo,
  classifyTwoLegSameExpiry,
} from '../services/multiLegService.js';
import { parseGrowwFnoPnl } from '../services/importers/growwFnoParser.js';
import { walkPositionStream, getInstrumentKey } from '../services/matchingService.js';

describe('Multi-Leg Strategy Detection Engine', () => {
  const userId = '507f1f77bcf86cd799439011';
  const expiry = new Date('2026-04-30T00:00:00.000Z');

  function makeLeg({
    id,
    symbol = 'NIFTY',
    segment = 'CE',
    direction = 'SHORT',
    strike = 2450000,
    qty = 75,
    entryPaise = 12000,
    exitPaise = 6000,
    enteredAt = '2026-04-23T04:00:00.000Z',
    exitedAt = '2026-04-23T09:00:00.000Z',
    exp = expiry,
    chargesPaise = 5000,
  }) {
    const gross =
      direction === 'LONG' ? (exitPaise - entryPaise) * qty : (entryPaise - exitPaise) * qty;
    return {
      _id: id,
      userId,
      tradeKey: `key-${id}`,
      symbol,
      rawSymbol: `${symbol} ${strike / 100} ${segment}`,
      exchange: 'NFO',
      segment,
      expiry: exp,
      strike,
      direction,
      entryQty: qty,
      exitQty: qty,
      avgEntryPaise: entryPaise,
      avgExitPaise: exitPaise,
      grossPnlPaise: gross,
      chargesPaise,
      netPnlPaise: gross - chargesPaise,
      status: 'CLOSED',
      enteredAt: new Date(enteredAt),
      exitedAt: new Date(exitedAt),
    };
  }

  it('detects a Short Straddle and computes exact integer-paise totals', () => {
    const ce = makeLeg({
      id: 'ce1',
      segment: 'CE',
      direction: 'SHORT',
      strike: 2450000,
      qty: 75,
      entryPaise: 14000,
      exitPaise: 9000,
      chargesPaise: 4000,
    });
    const pe = makeLeg({
      id: 'pe1',
      segment: 'PE',
      direction: 'SHORT',
      strike: 2450000,
      qty: 75,
      entryPaise: 13000,
      exitPaise: 10000,
      chargesPaise: 4000,
      enteredAt: '2026-04-23T04:00:15.000Z',
    });

    const groups = detectMultiLegStrategies([ce, pe]);
    expect(groups).toHaveLength(1);
    expect(groups[0].strategyType).toBe('SHORT_STRADDLE');
    expect(groups[0].strategyLabel).toBe('Short Straddle');
    expect(groups[0].legCount).toBe(2);
    // Gross: (14000-9000)*75 + (13000-10000)*75 = 375000 + 225000 = 600000
    expect(groups[0].grossPnlPaise).toBe(600000);
    expect(groups[0].chargesPaise).toBe(8000);
    expect(groups[0].netPnlPaise).toBe(592000);
    // Net credit received: (14000 + 13000) * 75 = 2025000
    expect(groups[0].netEntryPremiumPaise).toBe(2025000);
  });

  it('detects an Iron Condor with defined max profit and max loss', () => {
    const longPut = makeLeg({
      id: 'lp',
      segment: 'PE',
      direction: 'LONG',
      strike: 2400000, // 24000
      qty: 75,
      entryPaise: 4000,
      exitPaise: 1500,
    });
    const shortPut = makeLeg({
      id: 'sp',
      segment: 'PE',
      direction: 'SHORT',
      strike: 2420000, // 24200 (200 pt wing)
      qty: 75,
      entryPaise: 9000,
      exitPaise: 3000,
    });
    const shortCall = makeLeg({
      id: 'sc',
      segment: 'CE',
      direction: 'SHORT',
      strike: 2480000, // 24800
      qty: 75,
      entryPaise: 9500,
      exitPaise: 3500,
    });
    const longCall = makeLeg({
      id: 'lc',
      segment: 'CE',
      direction: 'LONG',
      strike: 2500000, // 25000 (200 pt wing)
      qty: 75,
      entryPaise: 4500,
      exitPaise: 1500,
    });

    const groups = detectMultiLegStrategies([longCall, shortPut, longPut, shortCall]);
    expect(groups).toHaveLength(1);
    const ic = groups[0];
    expect(ic.strategyType).toBe('IRON_CONDOR');
    expect(ic.legCount).toBe(4);
    expect(ic.category).toBe('DEFINED_RISK');
    // Net credit = (9000 - 4000 + 9500 - 4500) * 75 = 10000 * 75 = 750000 paise (₹7,500)
    expect(ic.netEntryPremiumPaise).toBe(750000);
    expect(ic.maxProfitPaise).toBe(750000);
    // Wing width = 20000 paise (200 pts) * 75 = 1500000 - 750000 = 750000
    expect(ic.maxLossPaise).toBe(750000);
  });

  it('detects Iron Butterfly when short Call and short Put share the same strike', () => {
    const legs = [
      makeLeg({ id: 'lp', segment: 'PE', direction: 'LONG', strike: 2430000, entryPaise: 5000 }),
      makeLeg({ id: 'sp', segment: 'PE', direction: 'SHORT', strike: 2450000, entryPaise: 12000 }),
      makeLeg({ id: 'sc', segment: 'CE', direction: 'SHORT', strike: 2450000, entryPaise: 13000 }),
      makeLeg({ id: 'lc', segment: 'CE', direction: 'LONG', strike: 2470000, entryPaise: 5500 }),
    ];

    const res = classifyFourLegCombo(legs);
    expect(res).not.toBeNull();
    expect(res.strategyType).toBe('IRON_BUTTERFLY');
  });

  it('detects Bull Call Spread and Bear Put Spread', () => {
    const longCall = makeLeg({ id: 'c1', segment: 'CE', direction: 'LONG', strike: 2440000, entryPaise: 18000 });
    const shortCall = makeLeg({ id: 'c2', segment: 'CE', direction: 'SHORT', strike: 2460000, entryPaise: 9000 });
    const cRes = classifyTwoLegSameExpiry(longCall, shortCall);
    expect(cRes.strategyType).toBe('BULL_CALL_SPREAD');

    const longPut = makeLeg({ id: 'p1', segment: 'PE', direction: 'LONG', strike: 2450000, entryPaise: 16000 });
    const shortPut = makeLeg({ id: 'p2', segment: 'PE', direction: 'SHORT', strike: 2430000, entryPaise: 8000 });
    const pRes = classifyTwoLegSameExpiry(longPut, shortPut);
    expect(pRes.strategyType).toBe('BEAR_PUT_SPREAD');
  });

  it('detects Calendar Spread across different expiries for intraday trades', () => {
    const nearLeg = makeLeg({
      id: 'cal1',
      segment: 'CE',
      direction: 'SHORT',
      strike: 2450000,
      exp: new Date('2026-04-23T00:00:00.000Z'),
    });
    const farLeg = makeLeg({
      id: 'cal2',
      segment: 'CE',
      direction: 'LONG',
      strike: 2450000,
      exp: new Date('2026-04-30T00:00:00.000Z'),
      enteredAt: '2026-04-23T04:01:00.000Z',
    });

    const groups = detectMultiLegStrategies([nearLeg, farLeg]);
    expect(groups).toHaveLength(1);
    expect(groups[0].strategyType).toBe('CALENDAR_SPREAD');
  });

  it('does not group directional trades entered far apart in time', () => {
    const leg1 = makeLeg({
      id: 't1',
      segment: 'CE',
      direction: 'LONG',
      strike: 2450000,
      enteredAt: '2026-04-23T04:00:00.000Z',
    });
    const leg2 = makeLeg({
      id: 't2',
      segment: 'PE',
      direction: 'LONG',
      strike: 2450000,
      enteredAt: '2026-04-23T08:30:00.000Z',
    });

    const groups = detectMultiLegStrategies([leg1, leg2]);
    expect(groups).toHaveLength(0);
  });

  it('detects Straddle and Strangles from synthetic Groww F&O sample data', () => {
    const samplePath = path.resolve(__dirname, '../../../sample-data/groww-fno-pnl-sample.csv');
    const csvContent = fs.readFileSync(samplePath, 'utf-8');
    const parsed = parseGrowwFnoPnl(csvContent, userId, 'batch-sample');

    const streams = new Map();
    parsed.executions.forEach((exec, idx) => {
      const key = getInstrumentKey(exec);
      if (!streams.has(key)) streams.set(key, []);
      streams.get(key).push({ ...exec, _id: `exec-${idx}` });
    });

    const matchedTrades = [];
    for (const [, stream] of streams.entries()) {
      stream.sort((a, b) => new Date(a.executedAt) - new Date(b.executedAt));
      const trades = walkPositionStream(stream);
      trades.forEach((t, i) => matchedTrades.push({ ...t, _id: `${t.tradeKey}-${i}` }));
    }

    const groups = detectMultiLegStrategies(matchedTrades);
    const types = groups.map((g) => g.strategyType);
    expect(types).toContain('LONG_STRADDLE');
    expect(types).toContain('LONG_STRANGLE');
    expect(groups.length).toBeGreaterThanOrEqual(4);
  });
});
