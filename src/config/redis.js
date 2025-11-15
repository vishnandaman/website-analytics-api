const redis = require('redis');
require('dotenv').config();

let redisClient = null;
let redisEnabled = false;

const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = process.env.REDIS_PORT || 6379;

try {
  redisClient = redis.createClient({
    socket: {
      host: REDIS_HOST,
      port: REDIS_PORT,
      connectTimeout: 2000,
      reconnectStrategy: () => false
    },
    password: process.env.REDIS_PASSWORD || undefined,
  });

  redisClient.on('error', (err) => {
    redisEnabled = false;
  });

  redisClient.on('connect', () => {
    redisEnabled = true;
    console.log('Redis connected');
  });

  redisClient.on('ready', () => {
    redisEnabled = true;
  });

  redisClient.on('end', () => {
    redisEnabled = false;
  });

  (async () => {
    try {
      await redisClient.connect();
      redisEnabled = true;
    } catch (error) {
      redisEnabled = false;
    }
  })();
} catch (error) {
  redisClient = null;
  redisEnabled = false;
}

module.exports = {
  client: redisClient,
  isEnabled: () => redisEnabled && redisClient && redisClient.isOpen,
  getClient: () => (redisEnabled && redisClient && redisClient.isOpen) ? redisClient : null
};

