import { describe, it, expect } from 'vitest';
import app from '../index.js';

// Simple supertest-less test using the app directly
describe('Health endpoint', () => {
  it('should return status ok', async () => {
    // We'll test the route handler directly
    const mockRes = {
      _status: null,
      _json: null,
      json(data) { this._json = data; return this; },
      status(code) { this._status = code; return this; },
    };
    const mockReq = {};

    // Import the router and test its handler
    const { default: healthRouter } = await import('../routes/health.js');
    const handler = healthRouter.stack[0].route.stack[0].handle;
    handler(mockReq, mockRes);

    expect(mockRes._json).toHaveProperty('status', 'ok');
    expect(mockRes._json).toHaveProperty('timestamp');
  });
});
