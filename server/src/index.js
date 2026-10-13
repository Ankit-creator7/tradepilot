import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import executionRouter from './routes/executions.js';
import tradeRouter from './routes/trades.js';
import strategyRouter from './routes/strategies.js';
import analyticsRouter from './routes/analytics.js';
import aiRouter from './routes/ai.js';

const app = express();

// Security and parsing middleware
app.use(helmet());
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/executions', executionRouter);
app.use('/api/trades', tradeRouter);
app.use('/api/strategies', strategyRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/ai', aiRouter);

// Error handler (must be last)
app.use(errorHandler);

// Start server (skip in test environment)
if (process.env.NODE_ENV !== 'test') {
  connectDB().catch((err) => {
    console.error('Failed to connect to MongoDB on startup:', err);
  });

  app.listen(config.port, () => {
    console.log(`Server running on port ${config.port}`);
  });
}

export default app;
