import { describe, it, expect } from 'vitest';
import { roundHalfAwayFromZero } from '../services/utils/rounding.js';

describe('roundHalfAwayFromZero', () => {
  it('should round half away from zero symmetrically for positive and negative numbers', () => {
    expect(roundHalfAwayFromZero(2.5)).toBe(3);
    expect(roundHalfAwayFromZero(-2.5)).toBe(-3);
    expect(roundHalfAwayFromZero(2.4)).toBe(2);
    expect(roundHalfAwayFromZero(-2.4)).toBe(-2);
    expect(roundHalfAwayFromZero(2.6)).toBe(3);
    expect(roundHalfAwayFromZero(-2.6)).toBe(-3);
    expect(roundHalfAwayFromZero(0)).toBe(0);
    expect(roundHalfAwayFromZero(-0)).toBe(-0);
  });
});
