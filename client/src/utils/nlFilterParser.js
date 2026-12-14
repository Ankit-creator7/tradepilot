/**
 * Deterministic natural-language parser for the Smart Query Filter inside FilterDrawerModal.
 * Converts plain-English trade queries into structured filter fields + optional date preset.
 */

export const EMPTY_TRADE_FILTERS = {
  symbols: [],
  directions: [],
  segments: [],
  statuses: [],
  minProfit: '',
  maxProfit: '',
  minHoldMinutes: '',
  maxHoldMinutes: '',
  minQty: '',
  maxQty: '',
  strategyIds: [],
  tags: [],
  notesFilter: 'ALL',
};

const KNOWN_TAGS = [
  'Followed Plan',
  'Stop Loss Respected',
  'FOMO Entry',
  'Overleveraged',
  'Exited Too Early',
  'Greed / No Exit',
  'Revenge Trade',
  'Hero-Zero',
  'Breakout Setup',
  'CPR Support/Resistance',
  'Trend Continuation',
  'Mean Reversion',
];

export function parseNaturalLanguageFilter(prompt, { availableSymbols = [], availableStrategies = [], availableTags = [] } = {}) {
  const raw = (prompt || '').trim();
  const p = raw.toLowerCase();
  const updates = {};
  const matchedSummary = [];

  if (!raw) return { updates, matchedSummary, datePreset: null };

  // 1. Date presets
  let datePreset = null;
  if (p.includes('today')) {
    datePreset = 'today';
    matchedSummary.push('Date: Today');
  } else if (p.includes('last week') || p.includes('past 7') || p.includes('7 days')) {
    datePreset = 'last7';
    matchedSummary.push('Date: Past 7 Days');
  } else if (p.includes('this week')) {
    datePreset = 'week';
    matchedSummary.push('Date: This Week');
  } else if (p.includes('last month') || p.includes('past 30') || p.includes('30 days')) {
    datePreset = 'last30';
    matchedSummary.push('Date: Past 30 Days');
  } else if (p.includes('this month')) {
    datePreset = 'month';
    matchedSummary.push('Date: This Month');
  } else if (p.includes('this year') || p.includes('2026') || p.includes('2025')) {
    datePreset = 'year';
    matchedSummary.push('Date: This Year');
  }

  // 2. Symbols
  const symbolPool = Array.from(
    new Set(['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX', 'BANKEX', ...availableSymbols]),
  );
  const matchedSymbols = symbolPool.filter((sym) => {
    const escaped = sym.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(raw);
  });
  if (matchedSymbols.length > 0) {
    updates.symbols = matchedSymbols;
    matchedSummary.push(`Symbols: ${matchedSymbols.join(', ')}`);
  }

  // 3. Order Type / Direction
  const directions = [];
  if (/\b(buy|long)\b/i.test(raw)) directions.push('LONG');
  if (/\b(sell|short)\b/i.test(raw)) directions.push('SHORT');
  if (directions.length > 0) {
    updates.directions = directions;
    matchedSummary.push(`Side: ${directions.map((d) => (d === 'LONG' ? 'Buy' : 'Sell')).join(', ')}`);
  }

  // 4. Segments (CE / PE / FUT / EQ)
  const segments = [];
  if (/\b(ce|call|calls)\b/i.test(raw)) segments.push('CE');
  if (/\b(pe|put|puts)\b/i.test(raw)) segments.push('PE');
  if (/\b(fut|future|futures)\b/i.test(raw)) segments.push('FUT');
  if (/\b(eq|equity|stock|stocks)\b/i.test(raw)) segments.push('EQ');
  if (segments.length > 0) {
    updates.segments = segments;
    matchedSummary.push(`Segment: ${segments.join(', ')}`);
  }

  // 5. Profit / Loss intent & numeric profit range
  const minProfitMatch = p.match(/(?:profit|pnl)\s*(?:>|>=|above|over|at least)\s*₹?\s*(-?\d+(?:\.\d+)?)/i);
  const maxProfitMatch = p.match(/(?:profit|pnl)\s*(?:<|<=|below|under)\s*₹?\s*(-?\d+(?:\.\d+)?)/i);
  if (minProfitMatch) {
    updates.minProfit = minProfitMatch[1];
    matchedSummary.push(`Min Profit: ₹${minProfitMatch[1]}`);
  } else if (/\b(profitable|profit|winning|winners|wins|green)\b/i.test(raw)) {
    updates.minProfit = '1';
    matchedSummary.push('Profitable (> ₹0)');
  }
  if (maxProfitMatch) {
    updates.maxProfit = maxProfitMatch[1];
    matchedSummary.push(`Max Profit: ₹${maxProfitMatch[1]}`);
  } else if (/\b(losing|loss|losses|losers|red)\b/i.test(raw)) {
    updates.maxProfit = '-1';
    matchedSummary.push('Losing (< ₹0)');
  }

  // 6. Hold time (minutes)
  const minHoldMatch = p.match(/(?:hold(?:\s*time)?|held)\s*(?:>|>=|over|above|more than)\s*(\d+)\s*(?:m|min|mins|minutes)?/i);
  const maxHoldMatch = p.match(/(?:hold(?:\s*time)?|held)\s*(?:<|<=|under|below|less than)\s*(\d+)\s*(?:m|min|mins|minutes)?/i);
  if (minHoldMatch) {
    updates.minHoldMinutes = minHoldMatch[1];
    matchedSummary.push(`Hold >= ${minHoldMatch[1]}m`);
  }
  if (maxHoldMatch) {
    updates.maxHoldMinutes = maxHoldMatch[1];
    matchedSummary.push(`Hold <= ${maxHoldMatch[1]}m`);
  }

  // 7. Volume / Qty range
  const minQtyMatch = p.match(/(?:qty|quantity|volume|lots?)\s*(?:>|>=|above|over|at least)\s*(\d+)/i);
  const maxQtyMatch = p.match(/(?:qty|quantity|volume|lots?)\s*(?:<|<=|below|under)\s*(\d+)/i);
  if (minQtyMatch) {
    updates.minQty = minQtyMatch[1];
    matchedSummary.push(`Qty >= ${minQtyMatch[1]}`);
  }
  if (maxQtyMatch) {
    updates.maxQty = maxQtyMatch[1];
    matchedSummary.push(`Qty <= ${maxQtyMatch[1]}`);
  }

  // 8. Strategies
  const matchedStratIds = availableStrategies
    .filter((s) => s.name && p.includes(s.name.toLowerCase()))
    .map((s) => s._id);
  if (matchedStratIds.length > 0) {
    updates.strategyIds = matchedStratIds;
    matchedSummary.push(`Strategy matched (${matchedStratIds.length})`);
  }

  // 9. Tags
  const tagPool = Array.from(new Set([...KNOWN_TAGS, ...availableTags]));
  const matchedTags = tagPool.filter((tag) => {
    const tLow = tag.toLowerCase();
    return p.includes(tLow) || (tLow === 'revenge trade' && p.includes('revenge')) || (tLow === 'fomo entry' && p.includes('fomo'));
  });
  if (matchedTags.length > 0) {
    updates.tags = matchedTags;
    matchedSummary.push(`Tags: ${matchedTags.join(', ')}`);
  }

  // 10. Notes / Planned status
  if (/\b(planned|plan setup)\b/i.test(raw)) {
    updates.statuses = ['PLANNED'];
    matchedSummary.push('Status: Planned');
  } else if (/\b(without notes|no notes|missing notes)\b/i.test(raw)) {
    updates.notesFilter = 'WITHOUT_NOTES';
    matchedSummary.push('Missing Notes');
  } else if (/\b(with notes|has notes|with plan)\b/i.test(raw)) {
    updates.notesFilter = 'WITH_NOTES';
    matchedSummary.push('With Notes');
  }

  return { updates, matchedSummary, datePreset };
}
