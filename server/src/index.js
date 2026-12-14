import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import executionRouter from './routes/executions.js';
import tradeRouter from './routes/trades.js';
import strategyRouter from './routes/strategies.js';
import analyticsRouter from './routes/analytics.js';
import aiRouter from './routes/ai.js';
import multiLegRouter from './routes/multiLeg.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

if (config.nodeEnv === 'production' || process.env.VERCEL) {
  app.set('trust proxy', 1);
}

// Security and parsing middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
      },
    },
  }),
);
const allowedOrigins = new Set(
  [
    ...(config.clientOrigin ? config.clientOrigin.split(',').map((o) => o.trim()) : []),
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : null,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null,
  ].filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.nodeEnv !== 'production' || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      const err = new Error('Origin not allowed by CORS');
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/executions', executionRouter);
app.use('/api/trades', tradeRouter);
app.use('/api/strategies', strategyRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/multi-leg', multiLegRouter);

// Serve built React client in standalone production (Vercel serves client/dist natively)
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (!process.env.VERCEL && config.nodeEnv === 'production' && fs.existsSync(path.join(clientDistPath, 'index.html'))) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Error handler (must be last)
app.use(errorHandler);

// Start standalone HTTP server (skip in test and Vercel serverless environments)
if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  if (config.nodeEnv === 'production' && config.hasInsecureJwtSecret) {
    console.error('FATAL: JWT_SECRET must be set to a strong secret (>= 16 chars) in production.');
    process.exit(1);
  }

  connectDB().catch((err) => {
    console.error('Failed to connect to MongoDB on startup:', err);
  });

  const server = app.listen(config.port, () => {
    console.log(`Server running on port ${config.port} (${config.nodeEnv})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

export default app;
