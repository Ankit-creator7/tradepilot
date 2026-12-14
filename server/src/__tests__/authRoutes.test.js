import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import User from '../models/User.js';
import * as authService from '../services/authService.js';
import * as demoSeedService from '../services/demoSeedService.js';

describe('Auth routes', () => {
  describe('POST /api/auth/register validation', () => {
    it('returns 400 when email is invalid', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'bad-email', password: 'password123' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
      expect(res.body.error.message).toMatch(/Invalid email/i);
    });

    it('returns 400 when password is too short', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'trader@test.com', password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
      expect(res.body.error.message).toMatch(/at least 8 characters/i);
    });
  });

  describe('POST /api/auth/login validation', () => {
    it('returns 400 when password is missing', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'trader@test.com', password: '' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });
  });

  describe('GET /api/auth/me protection', () => {
    it('returns 401 when no token is provided', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.error.message).toMatch(/Authentication required/i);
    });

    it('returns 401 when token is invalid', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid-token');
      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('clears token cookie and returns 200', async () => {
      const res = await request(app).post('/api/auth/logout');
      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/Logged out successfully/i);
    });
  });

  describe('POST /api/auth/demo', () => {
    it('logs into seeded demo user and returns token + user', async () => {
      const demoUser = {
        _id: '507f1f77bcf86cd799439099',
        email: 'demo@tradepilot.in',
        name: 'Arjun Mehta (Demo)',
        defaultBroker: 'groww',
      };
      vi.spyOn(demoSeedService, 'seedDemoAccount').mockResolvedValue({
        user: {
          id: demoUser._id,
          email: demoUser.email,
          name: demoUser.name,
          defaultBroker: demoUser.defaultBroker,
        },
        tradesCount: 36,
        multiLegDetectedCount: 7,
      });
      vi.spyOn(User, 'findById').mockResolvedValue(demoUser);

      const res = await request(app).post('/api/auth/demo');
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('demo@tradepilot.in');
      expect(res.body.token).toBeTruthy();
      expect(res.body.demo.tradesCount).toBe(36);
    });
  });
});
