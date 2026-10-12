import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { config } from '../config/env.js';

export class AuthError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
    this.name = 'AuthError';
  }
}

/**
 * Generate a JWT signed token for a user.
 * @param {object} user
 * @returns {string}
 */
export function generateToken(user) {
  const payload = {
    sub: user._id.toString(),
    email: user.email,
  };

  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: '7d',
  });
}

/**
 * Verify a JWT token.
 * @param {string} token
 * @returns {object} decoded payload
 */
export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch (err) {
    throw new AuthError('Invalid or expired authentication token', 401);
  }
}

/**
 * Register a new user.
 * @param {object} input
 * @returns {Promise<{user: object, token: string}>}
 */
export async function registerUser({ email, password, name, defaultBroker }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AuthError('An account with this email already exists', 409);
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    email: normalizedEmail,
    passwordHash,
    name: name?.trim() || '',
    defaultBroker: defaultBroker || 'zerodha',
  });

  const token = generateToken(user);

  return {
    user: user.toSafeObject(),
    token,
  };
}

/**
 * Authenticate existing user with email and password.
 * @param {object} input
 * @returns {Promise<{user: object, token: string}>}
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new AuthError('Invalid email or password', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AuthError('Invalid email or password', 401);
  }

  const token = generateToken(user);

  return {
    user: user.toSafeObject(),
    token,
  };
}
