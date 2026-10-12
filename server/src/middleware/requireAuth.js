import { verifyToken, AuthError } from '../services/authService.js';
import User from '../models/User.js';

export async function requireAuth(req, res, next) {
  try {
    let token = null;

    // 1. Check HTTP-only cookie
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    // 2. Fallback to Authorization: Bearer <token>
    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }

    if (!token) {
      return res.status(401).json({
        error: { message: 'Authentication required' },
      });
    }

    const payload = verifyToken(token);
    const user = await User.findById(payload.sub);

    if (!user) {
      return res.status(401).json({
        error: { message: 'User account no longer exists' },
      });
    }

    req.user = user.toSafeObject();
    next();
  } catch (err) {
    if (err instanceof AuthError) {
      return res.status(err.status).json({
        error: { message: err.message },
      });
    }
    return res.status(401).json({
      error: { message: 'Invalid authentication session' },
    });
  }
}
