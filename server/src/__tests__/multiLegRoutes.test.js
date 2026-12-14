import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import User from '../models/User.js';
import MultiLegGroup from '../models/MultiLegGroup.js';
import * as authService from '../services/authService.js';
import * as multiLegService from '../services/multiLegService.js';

describe('Multi-Leg Strategy API Routes', () => {
  const dummyUser = {
    _id: '507f1f77bcf86cd799439011',
    email: 'trader@example.com',
    name: 'Test Trader',
    toSafeObject() {
      return { id: this._id, email: this.email, name: this.name };
    },
  };

  const validToken = authService.generateToken(dummyUser);

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated access with 401', async () => {
    const res = await request(app).get('/api/multi-leg');
    expect(res.status).toBe(401);
  });

  it('returns detected multi-leg strategies for authenticated user', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    vi.spyOn(multiLegService, 'getUserMultiLegGroupsService').mockResolvedValue({
      totalGroups: 1,
      closedCount: 1,
      winRate: 100,
      totalNetPnlPaise: 520000,
      totalChargesPaise: 18000,
      byStrategyType: [
        {
          strategyType: 'IRON_CONDOR',
          strategyLabel: 'Iron Condor',
          category: 'DEFINED_RISK',
          count: 1,
          closedCount: 1,
          winCount: 1,
          winRate: 100,
          netPnlPaise: 520000,
        },
      ],
      groups: [{ _id: 'g1', strategyType: 'IRON_CONDOR', strategyLabel: 'Iron Condor' }],
    });

    const res = await request(app)
      .get('/api/multi-leg')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(200);
    expect(res.body.totalGroups).toBe(1);
    expect(res.body.byStrategyType[0].strategyLabel).toBe('Iron Condor');
  });

  it('runs detection on POST /api/multi-leg/detect', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    vi.spyOn(multiLegService, 'syncUserMultiLegGroupsService').mockResolvedValue({
      detectedCount: 2,
      groups: [],
    });
    vi.spyOn(multiLegService, 'getUserMultiLegGroupsService').mockResolvedValue({
      totalGroups: 2,
      closedCount: 2,
      winRate: 50,
      totalNetPnlPaise: 100000,
      totalChargesPaise: 12000,
      byStrategyType: [],
      groups: [],
    });

    const res = await request(app)
      .post('/api/multi-leg/detect')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(200);
    expect(res.body.detectedCount).toBe(2);
    expect(res.body.message).toMatch(/Detected 2 multi-leg/i);
  });

  it('updates notes on PATCH /api/multi-leg/:id', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    vi.spyOn(MultiLegGroup, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: 'g1',
        notes: 'Exited short wings before RBI policy',
      }),
    });

    const res = await request(app)
      .patch('/api/multi-leg/g1')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ notes: 'Exited short wings before RBI policy' });

    expect(res.status).toBe(200);
    expect(res.body.group.notes).toBe('Exited short wings before RBI policy');
  });
});
