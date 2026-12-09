import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

const AUTH_CACHE_TTL_MS = 15000;
const authUserCache = new Map();

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication token required' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const useCache = env.nodeEnv !== 'test';
    const cacheKey = String(decoded.id);
    const cached = useCache ? authUserCache.get(cacheKey) : null;

    let user;
    if (cached && cached.expiresAt > Date.now()) {
      user = cached.user;
    } else {
      user = await User.findById(decoded.id).select('-passwordHash').populate('department').lean();
      if (useCache && user && user.isActive) {
        if (authUserCache.size > 200) authUserCache.clear();
        authUserCache.set(cacheKey, { user, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
      }
    }

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User account not found or inactive' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

/**
 * Role-based access control middleware.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: role ${req.user.role} lacks permission. Required: ${allowedRoles.join(', ')}`,
      });
    }
    next();
  };
}
