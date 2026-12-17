const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const postRoutes = require('./routes/posts');
const commentRoutes = require('./routes/comments');
const errorHandler = require('./middleware/errorHandler');
const AppError = require('./utils/AppError');
const { UPLOADS_ROOT } = require('./middleware/upload');

const app = express();

// Security & proxy hardening
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Core middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Static files (uploaded media + frontend public assets)
app.use('/uploads', express.static(UPLOADS_ROOT));
app.use(express.static(path.resolve(__dirname, '../public')));

// Health check
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'pulse-api' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api', commentRoutes);

// 404 handler for unknown API routes (JSON)
app.all('/api/*', (req, _res, next) => {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404));
});

// Custom 404 page for unknown frontend routes (HTML)
app.use((_req, res) => {
  res.status(404).sendFile(path.resolve(__dirname, '../public/404.html'));
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
