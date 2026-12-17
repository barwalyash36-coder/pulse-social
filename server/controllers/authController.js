const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const SALT_ROUNDS = 10;
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_MS,
  };
}

function signAuthToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET environment variable is not configured', 500);
  }
  return jwt.sign({ sub: userId.toString() }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/**
 * POST /api/auth/register
 * Register a new user, hash password, set HttpOnly JWT cookie.
 */
async function register(req, res, next) {
  try {
    const { username, display_name, email, password } = req.body;

    if (
      typeof username !== 'string' ||
      typeof display_name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !username.trim() ||
      !display_name.trim() ||
      !email.trim()
    ) {
      return next(new AppError('Username, display name, email, and password are required', 400));
    }

    if (password.length < 8) {
      return next(new AppError('Password must be at least 8 characters long', 400));
    }

    const normalizedUsername = String(username).trim().toLowerCase();
    const normalizedEmail = String(email).trim().toLowerCase();

    const existingUser = await User.findOne({
      $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
    });

    if (existingUser) {
      const conflictField = existingUser.username === normalizedUsername ? 'username' : 'email';
      return next(new AppError(`An account with that ${conflictField} already exists`, 409));
    }

    const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await User.create({
      username: normalizedUsername,
      display_name: String(display_name).trim(),
      email: normalizedEmail,
      password_hash,
    });

    const token = signAuthToken(user._id);
    res.cookie('token', token, getCookieOptions());

    return res.status(201).json({
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 * Authenticate by username or email + password, set HttpOnly JWT cookie.
 */
async function login(req, res, next) {
  try {
    const rawIdentifier = req.body.identifier || req.body.email || req.body.username;
    const { password } = req.body;

    if (
      typeof rawIdentifier !== 'string' ||
      typeof password !== 'string' ||
      !rawIdentifier.trim() ||
      !password
    ) {
      return next(new AppError('Username/email and password are required', 400));
    }

    const identifier = String(rawIdentifier).trim().toLowerCase();

    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+password_hash');

    if (!user) {
      return next(new AppError('Invalid credentials', 401));
    }

    const isMatch = await user.comparePassword(String(password));
    if (!isMatch) {
      return next(new AppError('Invalid credentials', 401));
    }

    const token = signAuthToken(user._id);
    res.cookie('token', token, getCookieOptions());

    return res.status(200).json({
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 * Clear the HttpOnly auth cookie.
 */
function logout(_req, res) {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });

  return res.status(200).json({
    message: 'Logged out successfully',
  });
}

/**
 * GET /api/auth/me
 * Return the currently authenticated user's safe profile.
 */
function getMe(req, res) {
  return res.status(200).json({
    user: req.user.toSafeJSON(),
  });
}

module.exports = {
  register,
  login,
  logout,
  getMe,
};
