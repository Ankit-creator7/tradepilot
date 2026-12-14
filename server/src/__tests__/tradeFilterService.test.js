import { describe, it, expect } from 'vitest';
import { matchesTradeFilters, parseTradeFilterParams } from '../services/tradeFilterService.js';

describe('tradeFilterService symbol boundary matching', () => {
  const niftyTrade = {
    symbol: 'NIFTY',
    rawSymbol: 'NIFTY 23 APR 26 24400 CALL',
    direction: 'LONG',
    segment: 'CE',
    status: 'CLOSED',
    netPnlPaise: 50000,
    entryQty: 75,
    exitQty: 75,
    enteredAt: new Date('2026-04-10T09:30:00Z'),
    exitedAt: new Date('2026-04-10T10:15:00Z'),
  };

  const bankNiftyTrade = {
    symbol: 'BANKNIFTY',
    rawSymbol: 'BANKNIFTY 23 APR 26 52000 CALL',
    direction: 'LONG',
    segment: 'CE',
    status: 'CLOSED',
    netPnlPaise: 80000,
    entryQty: 30,
    exitQty: 30,
    enteredAt: new Date('2026-04-10T09:35:00Z'),
    exitedAt: new Date('2026-04-10T10:25:00Z'),
  };

  const finNiftyTrade = {
    symbol: 'FINNIFTY',
    rawSymbol: 'FINNIFTY-24000-PE',
    direction: 'SHORT',
    segment: 'PE',
    status: 'CLOSED',
    netPnlPaise: -20000,
    entryQty: 40,
    exitQty: 40,
    enteredAt: new Date('2026-04-10T11:00:00Z'),
    exitedAt: new Date('2026-04-10T11:20:00Z'),
  };

  it('matches NIFTY without pulling in BANKNIFTY or FINNIFTY via substring collision', () => {
    const filters = parseTradeFilterParams({ symbols: 'NIFTY' });
    expect(matchesTradeFilters(niftyTrade, filters)).toBe(true);
    expect(matchesTradeFilters(bankNiftyTrade, filters)).toBe(false);
    expect(matchesTradeFilters(finNiftyTrade, filters)).toBe(false);
  });

  it('matches FINNIFTY when hyphenated in rawSymbol', () => {
    const filters = parseTradeFilterParams({ symbols: 'FINNIFTY' });
    expect(matchesTradeFilters(finNiftyTrade, filters)).toBe(true);
    expect(matchesTradeFilters(niftyTrade, filters)).toBe(false);
  });

  it('combines symbol filter cleanly with profit range', () => {
    const filters = parseTradeFilterParams({ symbols: 'NIFTY,FINNIFTY', minPnlPaise: '0' });
    expect(matchesTradeFilters(niftyTrade, filters)).toBe(true);
    expect(matchesTradeFilters(finNiftyTrade, filters)).toBe(false);
  });
});
