import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import handler from '../../../api/index.js';
import * as db from '../config/db.js';
import { config } from '../config/env.js';

describe('Vercel Serverless Handler (api/index.js)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows /api/health to respond 200 even when database is unavailable', async () => {
    vi.spyOn(db, 'connectDB').mockRejectedValue(new Error('Atlas unreachable'));

    const res = await request(handler).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('disconnected');
  });

  it('returns 503 JSON for API data routes when connectDB fails', async () => {
    vi.spyOn(db, 'connectDB').mockRejectedValue(new Error('Atlas unreachable'));

    const res = await request(handler).get('/api/trades');

    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/Database temporarily unavailable/i);
  });

  it('returns 500 cleanly instead of crashing when JWT_SECRET is insecure in production', async () => {
    const prevNodeEnv = config.nodeEnv;
    const prevInsecure = config.hasInsecureJwtSecret;
    config.nodeEnv = 'production';
    config.hasInsecureJwtSecret = true;

    try {
      const res = await request(handler).get('/api/trades');
      expect(res.status).toBe(500);
      expect(res.body.error.message).toMatch(/JWT_SECRET/i);
    } finally {
      config.nodeEnv = prevNodeEnv;
      config.hasInsecureJwtSecret = prevInsecure;
    }
  });

  it('connects DB and delegates cleanly to Express app', async () => {
    const connectSpy = vi.spyOn(db, 'connectDB').mockResolvedValue({});

    const res = await request(handler).get('/api/health');

    expect(res.status).toBe(200);
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(res.body.status).toBe('ok');
  });
});
