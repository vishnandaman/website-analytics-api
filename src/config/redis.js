const redis = require('redis');
require('dotenv').config();

// Redis client setup
// If Redis is not available, app will work without caching
let redisClient = null;
let redisEnabled = false;

const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = process.env.REDIS_PORT || 6379;

try {
  redisClient = redis.createClient({
    socket: {
      host: REDIS_HOST,
      port: REDIS_PORT,
      connectTimeout: 2000, // 2 second timeout
      reconnectStrategy: () => {
        // Don't retry - Redis is optional, fail silently
        return false;
      }
    },
    password: process.env.REDIS_PASSWORD || undefined,
  });

  // Handle Redis errors
  redisClient.on('error', (err) => {
    redisEnabled = false;
  });

  redisClient.on('connect', () => {
    redisEnabled = true;
    console.log('Redis: Connected (caching enabled)');
  });

  redisClient.on('ready', () => {
    redisEnabled = true;
  });

  redisClient.on('end', () => {
    redisEnabled = false;
  });

  // Try to connect (non-blocking)
  (async () => {
    try {
      await redisClient.connect();
      redisEnabled = true;
      console.log('Redis connected');
    } catch (error) {
      // Redis not available - app will work without caching
      redisEnabled = false;
    }
  })();
} catch (error) {
  // Redis not configured - continue without it
  redisClient = null;
  redisEnabled = false;
}

// Export a wrapper that checks if Redis is available
module.exports = {
  client: redisClient,
  isEnabled: () => redisEnabled && redisClient && redisClient.isOpen,
  getClient: () => (redisEnabled && redisClient && redisClient.isOpen) ? redisClient : null
};

