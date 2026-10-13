/**
 * Versioned Indian Market F&O Charges Rate Configuration.
 * Rates are versioned with `effectiveFrom` timestamps.
 * The charges engine matches `executionDate >= effectiveFrom`.
 */
export const rateConfig = [
  {
    effectiveFrom: '2026-04-01T00:00:00.000Z',
    description: 'Post April 1 2026 Revised STT Rates',
    brokerage: {
      flatMaxPaise: 2000, // ₹20 in paise per executed order
      percentRate: 0.03, // 0.03% or ₹20 whichever is lower
    },
    stt: {
      // Options: 0.15% on premium sell side, rounded to nearest rupee (100 paise)
      optionsSellPercent: 0.15,
      // Futures: 0.05% on turnover sell side, rounded to nearest rupee (100 paise)
      futuresSellPercent: 0.05,
      roundingPaise: 100, // Nearest Rupee
    },
    exchangeTxn: {
      // NSE rates (~0.0495% on premium for options, 0.00173% for futures)
      optionsPercent: 0.0495,
      futuresPercent: 0.00173,
    },
    sebi: {
      // ₹10 per crore (0.0001%)
      turnoverPercent: 0.0001,
    },
    stampDuty: {
      // Buy side only: 0.003% for options, 0.002% for futures
      optionsBuyPercent: 0.003,
      futuresBuyPercent: 0.002,
    },
    gst: {
      percent: 18.0, // 18% on (Brokerage + Exchange Txn + SEBI)
    },
  },
  {
    effectiveFrom: '2024-04-01T00:00:00.000Z',
    description: 'Pre-April 2026 STT Rates (Applicable for March 2026 trades)',
    brokerage: {
      flatMaxPaise: 2000, // ₹20 in paise per executed order
      percentRate: 0.03,
    },
    stt: {
      // Options: 0.10% on premium sell side, rounded to nearest rupee (100 paise)
      optionsSellPercent: 0.10,
      // Futures: 0.02% on turnover sell side
      futuresSellPercent: 0.02,
      roundingPaise: 100,
    },
    exchangeTxn: {
      optionsPercent: 0.0495,
      futuresPercent: 0.00173,
    },
    sebi: {
      turnoverPercent: 0.0001,
    },
    stampDuty: {
      optionsBuyPercent: 0.003,
      futuresBuyPercent: 0.002,
    },
    gst: {
      percent: 18.0,
    },
  },
];

/**
 * Get active rate configuration set for a given execution timestamp.
 * @param {Date|string} date
 * @returns {object} rate set
 */
export function getRateConfigForDate(date) {
  const targetTime = new Date(date).getTime();
  for (const set of rateConfig) {
    if (targetTime >= new Date(set.effectiveFrom).getTime()) {
      return set;
    }
  }
  return rateConfig[rateConfig.length - 1];
}
