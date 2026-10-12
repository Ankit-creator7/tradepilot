import crypto from 'crypto';
import { roundHalfAwayFromZero } from '../utils/rounding.js';

const MONTH_MAP = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

/**
 * Parses a Groww F&O Scrip Name into structured contract details.
 * Examples:
 *  - "NIFTY 02 MAR 26 24850 Put" -> symbol: NIFTY, expiry: 2026-03-02, strike: 2485000, segment: PE, exchange: NFO
 *  - "SENSEX 19 MAR 26 75000 Call" -> symbol: SENSEX, expiry: 2026-03-19, strike: 7500000, segment: CE, exchange: BFO
 *  - "NIFTY 26 MAR 26 Fut" -> symbol: NIFTY, expiry: 2026-03-26, strike: null, segment: FUT, exchange: NFO
 *
 * @param {string} scripName
 * @returns {object} { symbol, exchange, segment, expiry, strike }
 */
export function parseGrowwFnoScrip(scripName) {
  if (!scripName || typeof scripName !== 'string') {
    throw new Error(`Invalid Scrip Name: ${scripName}`);
  }

  const trimmed = scripName.trim();
  // Regex pattern: <SYMBOL> <DD> <MMM> <YY> [<STRIKE>] <Call|Put|Fut>
  const match = trimmed.match(
    /^([A-Z0-9]+)\s+(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2,4})(?:\s+(\d+(?:\.\d+)?))?\s+(Call|Put|Fut|CE|PE)$/i,
  );

  if (!match) {
    throw new Error(`Unable to parse Groww F&O Scrip Name: "${trimmed}"`);
  }

  const [, rawSymbol, dayStr, monthStr, yearStr, strikeStr, typeStr] = match;

  const symbol = rawSymbol.toUpperCase();
  const day = dayStr.padStart(2, '0');
  const month = MONTH_MAP[monthStr.toUpperCase()];
  if (!month) {
    throw new Error(`Unknown month in Scrip Name: "${monthStr}"`);
  }

  const fullYear = yearStr.length === 2 ? `20${yearStr}` : yearStr;
  // Expiry as UTC midnight Date
  const expiry = new Date(`${fullYear}-${month}-${day}T00:00:00.000Z`);

  let segment = 'FUT';
  let strike = null;

  const normalizedType = typeStr.toUpperCase();
  if (normalizedType === 'CALL' || normalizedType === 'CE') {
    segment = 'CE';
    strike = roundHalfAwayFromZero(parseFloat(strikeStr) * 100);
  } else if (normalizedType === 'PUT' || normalizedType === 'PE') {
    segment = 'PE';
    strike = roundHalfAwayFromZero(parseFloat(strikeStr) * 100);
  } else if (normalizedType === 'FUT') {
    segment = 'FUT';
    strike = null;
  }

  // BSE vs NSE derivatives: SENSEX and BANKEX trade on BFO; NIFTY, BANKNIFTY on NFO
  const exchange = symbol === 'SENSEX' || symbol === 'BANKEX' ? 'BFO' : 'NFO';

  return {
    symbol,
    exchange,
    segment,
    expiry,
    strike,
  };
}

/**
 * Parses dates formatted as "02 Mar 2026" or "02-03-2026" in IST into UTC midnight Date.
 * @param {string} dateStr
 * @returns {Date}
 */
export function parseGrowwDate(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.trim().split(/[\s-]+/);
  if (parts.length === 3) {
    const day = parts[0].padStart(2, '0');
    let month = parts[1];
    if (isNaN(month)) {
      month = MONTH_MAP[month.toUpperCase()];
    } else {
      month = month.padStart(2, '0');
    }
    const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
    return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  }
  return new Date(dateStr);
}

/**
 * Parses full content of a Groww F&O P&L CSV statement.
 * Extracts:
 *  - reportSummary: { realisedPnlPaise, totalChargesPaise, itemizedCharges }
 *  - trades: Array of trade-level records with entry/exit fills in integer paise
 *
 * @param {string} csvText
 * @param {string} userId
 * @param {string} importBatchId
 * @returns {object} { summary, trades, executions, errors }
 */
export function parseGrowwFnoPnl(csvText, userId, importBatchId) {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim());
  const errors = [];

  let inSummaryCharges = false;
  let inTradeSection = false;

  const itemizedCharges = {};
  let totalChargesPaise = 0;
  let summaryRealisedPnlPaise = 0;

  const rawTradeRows = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    // Detect Summary section
    if (line.startsWith('Summary')) {
      continue;
    }

    if (line.startsWith('Charges')) {
      inSummaryCharges = true;
      continue;
    }

    if (inSummaryCharges) {
      if (line.startsWith('Realised trades') || line.startsWith('Futures') || line.startsWith('Options')) {
        inSummaryCharges = false;
      } else {
        const parts = line.split(',');
        const chargeName = parts[0]?.trim();
        const chargeVal = parseFloat(parts[1]?.trim());
        if (chargeName && !isNaN(chargeVal)) {
          const paise = roundHalfAwayFromZero(chargeVal * 100);
          if (chargeName === 'Total') {
            totalChargesPaise = paise;
          } else {
            itemizedCharges[chargeName] = paise;
          }
        }
      }
    }

    // Capture Realised P&L from Summary block
    if (line.startsWith('Total,') && !inSummaryCharges && !inTradeSection) {
      const parts = line.split(',');
      const pnlVal = parseFloat(parts[1]?.trim());
      if (!isNaN(pnlVal)) {
        summaryRealisedPnlPaise = roundHalfAwayFromZero(pnlVal * 100);
      }
    }

    // Detect Realised trades (trade level) Options block
    if (line.startsWith('Realised trades (trade level)')) {
      inTradeSection = true;
      continue;
    }

    // Stop before disclaimer or contract level block
    if (line.startsWith('Disclaimer:') || line.startsWith('Realised trades (contract level)')) {
      inTradeSection = false;
    }

    if (inTradeSection) {
      // Look for data rows in Options or Futures
      if (
        line.startsWith('Scrip Name') ||
        line.startsWith('Futures') ||
        line.startsWith('Options') ||
        line.startsWith('Total')
      ) {
        continue;
      }

      const cols = line.split(',').map((c) => c.trim());
      // Expect: Scrip Name, Quantity, Buy Date, Buy Price, Buy Value, Sell Date, Sell Price, Sell Value, Realized P&L
      if (cols.length >= 9 && cols[0] && cols[1] && !isNaN(parseFloat(cols[1]))) {
        rawTradeRows.push(cols);
      }
    }
  }

  const trades = [];
  const executions = [];

  rawTradeRows.forEach((cols, idx) => {
    try {
      const [
        scripName,
        qtyStr,
        buyDateStr,
        buyPriceStr,
        buyValueStr,
        sellDateStr,
        sellPriceStr,
        sellValueStr,
        realizedPnlStr,
      ] = cols;

      const quantity = parseInt(qtyStr, 10);
      const buyPriceInPaise = roundHalfAwayFromZero(parseFloat(buyPriceStr) * 100);
      const buyValueInPaise = roundHalfAwayFromZero(parseFloat(buyValueStr) * 100);
      const sellPriceInPaise = roundHalfAwayFromZero(parseFloat(sellPriceStr) * 100);
      const sellValueInPaise = roundHalfAwayFromZero(parseFloat(sellValueStr) * 100);
      const reportedPnlPaise = roundHalfAwayFromZero(parseFloat(realizedPnlStr) * 100);

      const contract = parseGrowwFnoScrip(scripName);
      const buyDate = parseGrowwDate(buyDateStr);
      const sellDate = parseGrowwDate(sellDateStr);

      // Create Entry execution (BUY)
      const buyDedup = crypto
        .createHash('sha256')
        .update(`${userId}:groww:${scripName}:${buyDate.toISOString()}:BUY:${quantity}:${buyValueInPaise}`)
        .digest('hex');

      const entryExecution = {
        userId,
        broker: 'groww',
        orderId: `GROWW-BUY-${idx + 1}`,
        symbol: contract.symbol,
        rawSymbol: scripName,
        exchange: contract.exchange,
        segment: contract.segment,
        expiry: contract.expiry,
        strike: contract.strike,
        side: 'BUY',
        quantity,
        priceInPaise: buyPriceInPaise,
        valueInPaise: buyValueInPaise,
        executedAt: buyDate,
        dedupHash: buyDedup,
        importBatchId,
      };

      // Create Exit execution (SELL)
      const sellDedup = crypto
        .createHash('sha256')
        .update(`${userId}:groww:${scripName}:${sellDate.toISOString()}:SELL:${quantity}:${sellValueInPaise}`)
        .digest('hex');

      const exitExecution = {
        userId,
        broker: 'groww',
        orderId: `GROWW-SELL-${idx + 1}`,
        symbol: contract.symbol,
        rawSymbol: scripName,
        exchange: contract.exchange,
        segment: contract.segment,
        expiry: contract.expiry,
        strike: contract.strike,
        side: 'SELL',
        quantity,
        priceInPaise: sellPriceInPaise,
        valueInPaise: sellValueInPaise,
        executedAt: sellDate,
        dedupHash: sellDedup,
        importBatchId,
      };

      executions.push(entryExecution, exitExecution);

      // Calculate lot-level gross P&L: (exitPrice - entryPrice) * qty
      // Or (sellValue - buyValue)
      const calculatedPnlPaise = sellValueInPaise - buyValueInPaise;

      trades.push({
        scripName,
        contract,
        quantity,
        entryExecution,
        exitExecution,
        buyPriceInPaise,
        sellPriceInPaise,
        calculatedPnlPaise,
        reportedPnlPaise,
      });
    } catch (err) {
      errors.push({ lineIndex: idx, message: err.message, raw: cols });
    }
  });

  return {
    summary: {
      realisedPnlPaise: summaryRealisedPnlPaise,
      totalChargesPaise,
      itemizedCharges,
    },
    trades,
    executions,
    errors,
  };
}
