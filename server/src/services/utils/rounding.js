/**
 * Rounds half away from zero (commercial rounding).
 * Unlike Math.round, this treats positive and negative numbers symmetrically:
 *  roundHalfAwayFromZero(2.5) => 3
 *  roundHalfAwayFromZero(-2.5) => -3
 *
 * @param {number} n
 * @returns {number}
 */
export function roundHalfAwayFromZero(n) {
  return Math.sign(n) * Math.round(Math.abs(n));
}
