import { roundHalfAwayFromZero } from '../utils/rounding.js';
import { getRateConfigForDate } from './rateConfig.js';

/**
 * Calculates itemized charges for an execution or order.
 * Follows the Indian market F&O taxation rules:
 *  - Brokerage: calculated per order (capped at ₹20 = 2000 paise)
 *  - STT: only on SELL side for Options/Futures, rounded to nearest rupee (100 paise)
 *  - Exchange Txn: percentage on premium turnover
 *  - SEBI: ₹10/crore on turnover
 *  - Stamp duty: BUY side only
 *  - GST: 18% on (Brokerage + Exchange Txn + SEBI)
 *
 * @param {object} params
 * @param {string} params.segment - "CE" | "PE" | "FUT"
 * @param {string} params.side - "BUY" | "SELL"
 * @param {number} params.quantity
 * @param {number} params.priceInPaise
 * @param {Date} params.executedAt
 * @param {boolean} [params.includeBrokerage=true]
 * @returns {object} itemized charges in integer paise
 */
export function calculateExecutionCharges({
  segment,
  side,
  quantity,
  priceInPaise,
  executedAt,
  includeBrokerage = true,
}) {
  const rates = getRateConfigForDate(executedAt);
  const turnoverPaise = quantity * priceInPaise;

  // 1. Brokerage (₹20 = 2000 paise max, or 0.03% whichever is lower)
  let brokeragePaise = 0;
  if (includeBrokerage) {
    const rawBrokerage = (rates.brokerage.percentRate / 100) * turnoverPaise;
    brokeragePaise = Math.min(
      rates.brokerage.flatMaxPaise,
      roundHalfAwayFromZero(rawBrokerage),
    );
  }

  // 2. STT (Securities Transaction Tax) - SELL side only
  let sttPaise = 0;
  if (side === 'SELL') {
    const isOption = segment === 'CE' || segment === 'PE';
    const sttPercent = isOption
      ? rates.stt.optionsSellPercent
      : rates.stt.futuresSellPercent;

    const rawStt = (sttPercent / 100) * turnoverPaise;
    // STT is rounded to the nearest RUPEE (100 paise)
    sttPaise = roundHalfAwayFromZero(rawStt / 100) * 100;
  }

  // 3. Exchange Transaction Charges
  const isOption = segment === 'CE' || segment === 'PE';
  const txnPercent = isOption
    ? rates.exchangeTxn.optionsPercent
    : rates.exchangeTxn.futuresPercent;
  const exchangeTxnPaise = roundHalfAwayFromZero(
    (txnPercent / 100) * turnoverPaise,
  );

  // 4. SEBI Turnover Charges (0.0001% = ₹10 / crore)
  const sebiPaise = roundHalfAwayFromZero(
    (rates.sebi.turnoverPercent / 100) * turnoverPaise,
  );

  // 5. Stamp Duty - BUY side only
  let stampDutyPaise = 0;
  if (side === 'BUY') {
    const stampPercent = isOption
      ? rates.stampDuty.optionsBuyPercent
      : rates.stampDuty.futuresBuyPercent;
    stampDutyPaise = roundHalfAwayFromZero(
      (stampPercent / 100) * turnoverPaise,
    );
  }

  // 6. GST (18% on Brokerage + Exchange Txn + SEBI)
  const gstTaxableBasePaise = brokeragePaise + exchangeTxnPaise + sebiPaise;
  const gstPaise = roundHalfAwayFromZero(
    (rates.gst.percent / 100) * gstTaxableBasePaise,
  );

  const totalChargesPaise =
    brokeragePaise +
    sttPaise +
    exchangeTxnPaise +
    sebiPaise +
    stampDutyPaise +
    gstPaise;

  return {
    brokeragePaise,
    sttPaise,
    exchangeTxnPaise,
    sebiPaise,
    stampDutyPaise,
    gstPaise,
    totalChargesPaise,
  };
}
