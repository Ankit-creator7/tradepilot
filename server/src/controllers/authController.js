import { registerSchema, loginSchema } from '../validators/authValidator.js';
import { registerUser, loginUser, generateToken } from '../services/authService.js';
import { seedDemoAccount } from '../services/demoSeedService.js';
import User from '../models/User.js';
import { config } from '../config/env.js';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSameSite,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export async function register(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          message: parsed.error.errors[0]?.message || 'Validation error',
          details: parsed.error.errors,
        },
      });
    }

    const { user, token } = await registerUser(parsed.data);

    res.cookie('token', token, COOKIE_OPTIONS);
    res.status(201).json({
      user,
      token,
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          message: parsed.error.errors[0]?.message || 'Validation error',
          details: parsed.error.errors,
        },
      });
    }

    const { user, token } = await loginUser(parsed.data);

    res.cookie('token', token, COOKIE_OPTIONS);
    res.status(200).json({
      user,
      token,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req, res) {
  res.clearCookie('token', {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
  });
  res.status(200).json({
    message: 'Logged out successfully',
  });
}

export async function loginDemo(_req, res, next) {
  try {
    if (!config.demoEnabled) {
      return res.status(403).json({
        error: { message: 'Demo login is disabled in this environment' },
      });
    }

    const seeded = await seedDemoAccount();
    const userDoc = await User.findById(seeded.user.id);
    const token = generateToken(userDoc);

    res.cookie('token', token, COOKIE_OPTIONS);
    res.status(200).json({
      user: seeded.user,
      token,
      demo: {
        tradesCount: seeded.tradesCount,
        multiLegDetectedCount: seeded.multiLegDetectedCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.status(200).json({
    user: req.user,
  });
}
