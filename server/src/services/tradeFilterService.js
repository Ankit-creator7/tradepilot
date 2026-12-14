/**
 * Shared filter parser & predicate for TradePilot trades and analytics.
 * Ensures /api/trades and /api/analytics apply identical filtering rules.
 */

function parseCsvList(val) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.flatMap((v) => String(v).split(',')).map((s) => s.trim()).filter(Boolean);
  }
  return String(val)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseOptionalNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

export function parseTradeFilterParams(raw = {}) {
  const startMs = raw.startDate ? new Date(raw.startDate).getTime() : null;
  const endMs = raw.endDate ? new Date(raw.endDate).getTime() : null;

  return {
    startMs: startMs !== null && !Number.isNaN(startMs) ? startMs : null,
    endMs: endMs !== null && !Number.isNaN(endMs) ? endMs : null,
    symbols: parseCsvList(raw.symbols || raw.symbol).map((s) => s.toUpperCase()),
    directions: parseCsvList(raw.directions).map((d) => d.toUpperCase()),
    segments: parseCsvList(raw.segments).map((s) => s.toUpperCase()),
    statuses: parseCsvList(raw.statuses || raw.status).map((s) => s.toUpperCase()),
    strategyIds: parseCsvList(raw.strategyIds),
    tags: parseCsvList(raw.tags),
    minPnlPaise: parseOptionalNumber(raw.minPnlPaise),
    maxPnlPaise: parseOptionalNumber(raw.maxPnlPaise),
    minHoldMinutes: parseOptionalNumber(raw.minHoldMinutes),
    maxHoldMinutes: parseOptionalNumber(raw.maxHoldMinutes),
    minQty: parseOptionalNumber(raw.minQty),
    maxQty: parseOptionalNumber(raw.maxQty),
    notesFilter: raw.notesFilter || 'ALL', // 'ALL' | 'WITH_NOTES' | 'WITHOUT_NOTES'
  };
}

export function hasActiveTradeFilters(filters = {}) {
  return (
    filters.startMs !== null ||
    filters.endMs !== null ||
    (filters.symbols && filters.symbols.length > 0) ||
    (filters.directions && filters.directions.length > 0) ||
    (filters.segments && filters.segments.length > 0) ||
    (filters.statuses && filters.statuses.length > 0) ||
    (filters.strategyIds && filters.strategyIds.length > 0) ||
    (filters.tags && filters.tags.length > 0) ||
    filters.minPnlPaise !== null ||
    filters.maxPnlPaise !== null ||
    filters.minHoldMinutes !== null ||
    filters.maxHoldMinutes !== null ||
    filters.minQty !== null ||
    filters.maxQty !== null ||
    (filters.notesFilter && filters.notesFilter !== 'ALL')
  );
}

export function getTradeHoldMinutes(trade) {
  if (!trade?.enteredAt || !trade?.exitedAt) return null;
  const diffMs = new Date(trade.exitedAt).getTime() - new Date(trade.enteredAt).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return null;
  return Math.round(diffMs / (1000 * 60));
}

export function matchesTradeFilters(trade, parsedFilters) {
  if (!trade || !parsedFilters) return true;

  if (parsedFilters.startMs !== null || parsedFilters.endMs !== null) {
    const realized = trade.exitedAt || trade.enteredAt;
    if (!realized) return false;
    const ms = new Date(realized).getTime();
    if (Number.isNaN(ms)) return false;
    if (parsedFilters.startMs !== null && ms < parsedFilters.startMs) return false;
    if (parsedFilters.endMs !== null && ms > parsedFilters.endMs) return false;
  }

  if (parsedFilters.symbols.length > 0) {
    const sym = (trade.symbol || '').trim().toUpperCase();
    const rawSym = (trade.rawSymbol || '').trim().toUpperCase();
    const matched = parsedFilters.symbols.some((s) => {
      if (sym === s || rawSym === s) return true;
      return rawSym.startsWith(`${s} `) || rawSym.startsWith(`${s}-`);
    });
    if (!matched) return false;
  }

  if (parsedFilters.directions.length > 0) {
    if (!parsedFilters.directions.includes((trade.direction || '').toUpperCase())) return false;
  }

  if (parsedFilters.segments.length > 0) {
    if (!parsedFilters.segments.includes((trade.segment || '').toUpperCase())) return false;
  }

  if (parsedFilters.statuses.length > 0) {
    if (!parsedFilters.statuses.includes((trade.status || '').toUpperCase())) return false;
  }

  if (parsedFilters.strategyIds.length > 0) {
    const sid = trade.strategyId?._id
      ? trade.strategyId._id.toString()
      : trade.strategyId
      ? trade.strategyId.toString()
      : 'untagged';
    if (!parsedFilters.strategyIds.includes(sid)) return false;
  }

  if (parsedFilters.tags.length > 0) {
    const tradeTags = trade.tags || [];
    const hasMatch = parsedFilters.tags.some((t) => tradeTags.includes(t));
    if (!hasMatch) return false;
  }

  if (parsedFilters.minPnlPaise !== null) {
    if ((trade.netPnlPaise ?? 0) < parsedFilters.minPnlPaise) return false;
  }
  if (parsedFilters.maxPnlPaise !== null) {
    if ((trade.netPnlPaise ?? 0) > parsedFilters.maxPnlPaise) return false;
  }

  if (parsedFilters.minHoldMinutes !== null || parsedFilters.maxHoldMinutes !== null) {
    const holdMin = getTradeHoldMinutes(trade);
    if (holdMin === null) return false;
    if (parsedFilters.minHoldMinutes !== null && holdMin < parsedFilters.minHoldMinutes) return false;
    if (parsedFilters.maxHoldMinutes !== null && holdMin > parsedFilters.maxHoldMinutes) return false;
  }

  const qty = trade.exitQty || trade.entryQty || 0;
  if (parsedFilters.minQty !== null && qty < parsedFilters.minQty) return false;
  if (parsedFilters.maxQty !== null && qty > parsedFilters.maxQty) return false;

  if (parsedFilters.notesFilter === 'WITH_NOTES') {
    if (!trade.notes?.trim() && !trade.tradePlan?.trim()) return false;
  } else if (parsedFilters.notesFilter === 'WITHOUT_NOTES') {
    if (trade.notes?.trim() || trade.tradePlan?.trim()) return false;
  }

  return true;
}
