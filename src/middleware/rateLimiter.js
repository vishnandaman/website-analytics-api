const rateLimit = require('express-rate-limit');
require('dotenv').config();

// General rate limiter
const generalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    error: 'Too Many Requests',
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Event collection rate limiter
const eventCollectionLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 1000,
  message: {
    error: 'Too Many Requests',
    message: 'Too many event collection requests, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Analytics rate limiter
const analyticsLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 60,
  message: {
    error: 'Too Many Requests',
    message: 'Too many analytics requests, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  generalLimiter,
  eventCollectionLimiter,
  analyticsLimiter
};

