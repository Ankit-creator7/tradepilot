import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import User from '../models/User.js';
import Trade from '../models/Trade.js';
import Strategy from '../models/Strategy.js';
import * as authService from '../services/authService.js';
import * as multiLegService from '../services/multiLegService.js';

describe('Trades & Strategies Security and Regression Routes', () => {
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

  it('sanitizes Mongoose CastError on GET /api/trades/:id into 400 Invalid id', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    const castErr = Object.assign(new Error('Cast to ObjectId failed for value "bad-id"'), {
      name: 'CastError',
      path: '_id',
      value: 'bad-id',
    });
    vi.spyOn(Trade, 'findOne').mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            lean: vi.fn().mockRejectedValue(castErr),
          }),
        }),
      }),
    });

    const res = await request(app)
      .get('/api/trades/bad-id')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Invalid resource identifier/i);
  });

  it('prevents cross-user strategyId IDOR in POST /api/trades', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    vi.spyOn(Strategy, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    });

    const res = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        symbol: 'NIFTY',
        quantity: 65,
        plannedEntryPrice: 150,
        strategyId: '507f1f77bcf86cd799439099',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Selected strategy was not found/i);
  });

  it('rejects negative prices and zero quantity in POST /api/trades', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);

    const negPriceRes = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        symbol: 'NIFTY',
        quantity: 65,
        plannedEntryPrice: -10,
      });

    expect(negPriceRes.status).toBe(400);
    expect(negPriceRes.body.error.message).toMatch(/non-negative/i);

    const badQtyRes = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        symbol: 'NIFTY',
        quantity: 0,
        plannedEntryPrice: 100,
      });

    expect(badQtyRes.status).toBe(400);
    expect(badQtyRes.body.error.message).toMatch(/positive integer/i);
  });

  it('preserves historical exitedAt when updating notes on an already-closed trade even if unchanged exitPrice is sent', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    const historicalExitedAt = new Date('2026-10-13T09:42:00.000Z');
    const existingClosedTrade = {
      _id: '507f1f77bcf86cd799439022',
      userId: dummyUser._id,
      status: 'CLOSED',
      segment: 'CE',
      direction: 'LONG',
      entryQty: 65,
      avgEntryPaise: 15000,
      avgExitPaise: 25000,
      enteredAt: new Date('2026-10-13T09:20:00.000Z'),
      exitedAt: historicalExitedAt,
    };

    vi.spyOn(Trade, 'findOne').mockResolvedValue(existingClosedTrade);
    let capturedSet = null;
    vi.spyOn(Trade, 'findOneAndUpdate').mockImplementation((_filter, update) => {
      capturedSet = update.$set;
      return {
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ ...existingClosedTrade, ...update.$set }),
        }),
      };
    });
    vi.spyOn(multiLegService, 'syncUserMultiLegGroupsService').mockResolvedValue({ detectedCount: 0 });

    const res = await request(app)
      .patch(`/api/trades/${existingClosedTrade._id}`)
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        notes: 'Followed breakout rule cleanly',
        exitPrice: 250.0,
      });

    expect(res.status).toBe(200);
    expect(capturedSet.notes).toBe('Followed breakout rule cleanly');
    expect(capturedSet.exitedAt).toBeUndefined();
    expect(capturedSet.chargesPaise).toBeUndefined();
  });

  it('preserves historical exitedAt when updating exitPrice on an already-closed trade', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    const historicalExitedAt = new Date('2026-10-13T09:42:00.000Z');
    const existingClosedTrade = {
      _id: '507f1f77bcf86cd799439022',
      userId: dummyUser._id,
      status: 'CLOSED',
      segment: 'CE',
      direction: 'LONG',
      entryQty: 65,
      avgEntryPaise: 15000,
      avgExitPaise: 25000,
      enteredAt: new Date('2026-10-13T09:20:00.000Z'),
      exitedAt: historicalExitedAt,
    };

    vi.spyOn(Trade, 'findOne').mockResolvedValue(existingClosedTrade);
    let capturedSet = null;
    vi.spyOn(Trade, 'findOneAndUpdate').mockImplementation((_filter, update) => {
      capturedSet = update.$set;
      return {
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ ...existingClosedTrade, ...update.$set }),
        }),
      };
    });
    vi.spyOn(multiLegService, 'syncUserMultiLegGroupsService').mockResolvedValue({ detectedCount: 0 });

    const res = await request(app)
      .patch(`/api/trades/${existingClosedTrade._id}`)
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        exitPrice: 260.0,
      });

    expect(res.status).toBe(200);
    expect(capturedSet.avgExitPaise).toBe(26000);
    expect(capturedSet.exitedAt).toEqual(historicalExitedAt);
  });

  it('rejects duplicate strategy names in POST /api/strategies with 409', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(dummyUser);
    vi.spyOn(Strategy, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: '507f1f77bcf86cd799439033' }),
      }),
    });

    const res = await request(app)
      .post('/api/strategies')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ name: 'ORB Breakout' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already exists/i);
  });
});
