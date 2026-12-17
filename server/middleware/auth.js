const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET environment variable is not configured', 500);
  }
  return secret;
}

/**
 * Require a valid JWT in the HttpOnly `token` cookie.
 * Attaches the authenticated User document to `req.user` or responds with 401.
 */
async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies && req.cookies.token;
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError('User account no longer exists', 401));
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired session. Please log in again.', 401));
    }
    return next(err);
  }
}

/**
 * Attach `req.user` if a valid JWT cookie is present; otherwise continue as guest (`req.user = null`).
 */
async function optionalAuth(req, _res, next) {
  try {
    const token = req.cookies && req.cookies.token;
    if (!token) {
      req.user = null;
      return next();
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub);
    req.user = user || null;
    return next();
  } catch (_err) {
    req.user = null;
    return next();
  }
}

module.exports = { requireAuth, optionalAuth };
