import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { parseGrowwFnoScrip, parseGrowwFnoPnl } from '../services/importers/growwFnoParser.js';

describe('Groww F&O Scrip Name Parser', () => {
  it('parses NIFTY Put option correctly', () => {
    const res = parseGrowwFnoScrip('NIFTY 02 MAR 26 24850 Put');
    expect(res.symbol).toBe('NIFTY');
    expect(res.exchange).toBe('NFO');
    expect(res.segment).toBe('PE');
    expect(res.strike).toBe(2485000); // in paise (24850 * 100)
    expect(res.expiry.toISOString()).toBe('2026-03-02T00:00:00.000Z');
  });

  it('parses SENSEX Call option correctly into BFO', () => {
    const res = parseGrowwFnoScrip('SENSEX 19 MAR 26 75000 Call');
    expect(res.symbol).toBe('SENSEX');
    expect(res.exchange).toBe('BFO');
    expect(res.segment).toBe('CE');
    expect(res.strike).toBe(7500000);
    expect(res.expiry.toISOString()).toBe('2026-03-19T00:00:00.000Z');
  });

  it('parses NIFTY Future correctly', () => {
    const res = parseGrowwFnoScrip('NIFTY 26 MAR 26 Fut');
    expect(res.symbol).toBe('NIFTY');
    expect(res.exchange).toBe('NFO');
    expect(res.segment).toBe('FUT');
    expect(res.strike).toBeNull();
  });
});

describe('Groww F&O P&L Statement Parser (Ground Truth Validation)', () => {
  const samplePath = path.resolve(__dirname, '../../../sample-data/groww-fno-pnl-sample.csv');
  const csvContent = fs.readFileSync(samplePath, 'utf-8');

  it('parses the real statement with 0 errors', () => {
    const result = parseGrowwFnoPnl(csvContent, 'user-123', 'batch-test-1');
    expect(result.errors).toHaveLength(0);
    expect(result.trades).toHaveLength(25);
    expect(result.executions).toHaveLength(50); // 25 entry + 25 exit
  });

  it('matches Groww reported charges exactly to the paise', () => {
    const result = parseGrowwFnoPnl(csvContent, 'user-123', 'batch-test-1');
    const { summary } = result;

    // Groww reported: 1641.86 -> 164186 paise
    expect(summary.totalChargesPaise).toBe(164186);

    // Itemized charges
    expect(summary.itemizedCharges['Brokerage']).toBe(100000); // 1000.00
    expect(summary.itemizedCharges['Exchange Transaction Charges']).toBe(17565); // 175.65
    expect(summary.itemizedCharges['STT']).toBe(24700); // 247.00
    expect(summary.itemizedCharges['Stamp Duty']).toBe(700); // 7.00
    expect(summary.itemizedCharges['SEBI Turnover Charges']).toBe(50); // 0.50
    expect(summary.itemizedCharges['Total GST']).toBe(21171); // 211.71
  });

  it('matches Groww total realized P&L to the exact paise', () => {
    const result = parseGrowwFnoPnl(csvContent, 'user-123', 'batch-test-1');

    // Sum of individual calculated trade P&Ls
    const totalCalculatedPnl = result.trades.reduce(
      (sum, t) => sum + t.calculatedPnlPaise,
      0,
    );

    // Groww reported: -1136.25 -> -113625 paise
    expect(totalCalculatedPnl).toBe(-113625);
    expect(result.summary.realisedPnlPaise).toBe(-113625);
  });
});
