import { describe, it, expect } from 'vitest';
import { generateToken, verifyToken, AuthError } from '../services/authService.js';
import User from '../models/User.js';

describe('authService & User password helpers', () => {
  const dummyUser = {
    _id: '507f1f77bcf86cd799439011',
    email: 'test@tradepilot.internal',
  };

  it('should generate a valid JWT and verify it', () => {
    const token = generateToken(dummyUser);
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);

    const decoded = verifyToken(token);
    expect(decoded.sub).toBe(dummyUser._id);
    expect(decoded.email).toBe(dummyUser.email);
    expect(decoded.exp).toBeDefined();
  });

  it('should throw AuthError on malformed token', () => {
    expect(() => verifyToken('invalid.token.here')).toThrow(AuthError);
  });

  it('should hash password and verify candidate correctly', async () => {
    const plain = 'mySecretTradePass!23';
    const hash = await User.hashPassword(plain);

    expect(hash).not.toBe(plain);
    expect(hash.startsWith('$2')).toBe(true);

    const userInstance = new User({
      email: 'hashing@test.com',
      passwordHash: hash,
    });

    const isMatch = await userInstance.comparePassword(plain);
    expect(isMatch).toBe(true);

    const isWrongMatch = await userInstance.comparePassword('wrongPassword');
    expect(isWrongMatch).toBe(false);
  });
});
