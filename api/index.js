import app from '../server/src/index.js';
import { connectDB } from '../server/src/config/db.js';
import { config } from '../server/src/config/env.js';

function sendJsonError(res, status, message) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: { message } }));
}

export default async function handler(req, res) {
  const isHealthCheck = req.url === '/api/health' || req.url?.startsWith('/api/health?');

  if (config.nodeEnv === 'production' && config.hasInsecureJwtSecret && !isHealthCheck) {
    return sendJsonError(res, 500, 'Server configuration error: JWT_SECRET must be set (>= 16 chars).');
  }

  try {
    await connectDB();
  } catch (err) {
    console.error('Serverless DB connection error:', err.message);
    if (!isHealthCheck) {
      return sendJsonError(res, 503, 'Database temporarily unavailable. Verify MONGODB_URI configuration.');
    }
  }

  return app(req, res);
}
