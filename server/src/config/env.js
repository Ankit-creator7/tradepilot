import dotenv from 'dotenv';
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const rawJwtSecret = process.env.JWT_SECRET;

export const config = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/tradepilot',
  jwtSecret: rawJwtSecret || 'dev-secret-change-me',
  hasInsecureJwtSecret: !rawJwtSecret || rawJwtSecret === 'dev-secret-change-me' || rawJwtSecret.length < 16,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5175',
  nodeEnv,
  cookieSecure:
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : nodeEnv === 'production',
  cookieSameSite: process.env.COOKIE_SAME_SITE || 'lax',
  demoEnabled: process.env.ENABLE_DEMO_LOGIN !== 'false',
  demoEmail: process.env.DEMO_EMAIL || 'demo@tradepilot.in',
  demoPassword: process.env.DEMO_PASSWORD || 'DemoTrader@2026',
};
