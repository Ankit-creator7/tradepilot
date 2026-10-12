import { describe, it, expect } from 'vitest';
import { registerSchema, loginSchema } from '../validators/authValidator.js';

describe('authValidator', () => {
  describe('registerSchema', () => {
    it('should validate a valid registration payload', () => {
      const result = registerSchema.safeParse({
        email: 'trader@example.com',
        password: 'securePassword123',
        name: 'John Doe',
        defaultBroker: 'zerodha',
      });
      expect(result.success).toBe(true);
      expect(result.data.email).toBe('trader@example.com');
      expect(result.data.defaultBroker).toBe('zerodha');
    });

    it('should reject invalid email format', () => {
      const result = registerSchema.safeParse({
        email: 'not-an-email',
        password: 'securePassword123',
      });
      expect(result.success).toBe(false);
      expect(result.error.errors[0].message).toMatch(/Invalid email/i);
    });

    it('should reject password shorter than 8 characters', () => {
      const result = registerSchema.safeParse({
        email: 'trader@example.com',
        password: 'short',
      });
      expect(result.success).toBe(false);
      expect(result.error.errors[0].message).toMatch(/at least 8 characters/i);
    });

    it('should default defaultBroker to zerodha if omitted', () => {
      const result = registerSchema.safeParse({
        email: 'trader@example.com',
        password: 'securePassword123',
      });
      expect(result.success).toBe(true);
      expect(result.data.defaultBroker).toBe('zerodha');
    });

    it('should reject invalid broker name', () => {
      const result = registerSchema.safeParse({
        email: 'trader@example.com',
        password: 'securePassword123',
        defaultBroker: 'unknown_broker',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('loginSchema', () => {
    it('should validate valid login credentials', () => {
      const result = loginSchema.safeParse({
        email: 'trader@example.com',
        password: 'anyPassword',
      });
      expect(result.success).toBe(true);
    });

    it('should reject empty password or invalid email', () => {
      const emptyPass = loginSchema.safeParse({
        email: 'trader@example.com',
        password: '',
      });
      expect(emptyPass.success).toBe(false);

      const invalidEmail = loginSchema.safeParse({
        email: 'invalid-email',
        password: 'password',
      });
      expect(invalidEmail.success).toBe(false);
    });
  });
});
