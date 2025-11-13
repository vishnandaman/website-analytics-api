const { isEnabled, getClient } = require('../config/redis');

class Cache {
  static isAvailable() {
    return isEnabled();
  }

  static async get(key) {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      const client = getClient();
      if (!client) return null;
      
      const data = await client.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      return null;
    }
  }

  static async set(key, value, ttl = 300) {
    if (!this.isAvailable()) {
      return;
    }

    try {
      const client = getClient();
      if (!client) return;
      
      await client.setEx(key, ttl, JSON.stringify(value));
    } catch (error) {
      // Ignore cache errors
    }
  }

  static async del(key) {
    if (!this.isAvailable()) {
      return;
    }

    try {
      const client = getClient();
      if (!client) return;
      
      await client.del(key);
    } catch (error) {
      // Ignore cache errors
    }
  }

  static generateKey(prefix, ...params) {
    return `${prefix}:${params.join(':')}`;
  }
}

module.exports = Cache;

