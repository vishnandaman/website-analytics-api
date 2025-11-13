const pool = require('../config/database');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

class ApiKey {
  static generateKey() {
    return `ak_${crypto.randomBytes(32).toString('hex')}`;
  }

  static async hashKey(key) {
    return bcrypt.hash(key, 10);
  }

  static async compareKey(key, hash) {
    return bcrypt.compare(key, hash);
  }

  static async create(data) {
    const { app_id, expires_at } = data;
    const api_key = this.generateKey();
    const key_hash = await this.hashKey(api_key);
    
    const query = `
      INSERT INTO api_keys (app_id, api_key, key_hash, expires_at)
      VALUES ($1, $2, $3, $4)
      RETURNING id, app_id, api_key, expires_at, created_at
    `;
    const values = [app_id, api_key, key_hash, expires_at];
    const result = await pool.query(query, values);
    return result.rows[0];
  }

  static async findByKeyHash(keyHash) {
    const query = `
      SELECT ak.*, a.user_id, a.name as app_name
      FROM api_keys ak
      JOIN apps a ON ak.app_id = a.id
      WHERE ak.key_hash = $1 AND ak.is_revoked = FALSE
    `;
    const result = await pool.query(query, [keyHash]);
    return result.rows[0];
  }

  static async findByAppId(appId) {
    const query = `
      SELECT id, app_id, expires_at, created_at, revoked_at, is_revoked, last_used_at
      FROM api_keys
      WHERE app_id = $1
      ORDER BY created_at DESC
    `;
    const result = await pool.query(query, [appId]);
    return result.rows;
  }

  static async findValidKey(key) {
    // Get active keys and check hash
    // Since keys are hashed with bcrypt, we need to compare against stored hashes
    const query = `
      SELECT ak.*, a.user_id, a.name as app_name, a.is_active
      FROM api_keys ak
      JOIN apps a ON ak.app_id = a.id
      WHERE ak.is_revoked = FALSE AND a.is_active = TRUE
      ORDER BY ak.last_used_at DESC NULLS LAST, ak.created_at DESC
      LIMIT 1000
    `;
    const result = await pool.query(query);
    
    // Check each key until we find a match
    for (const apiKey of result.rows) {
      const isValid = await this.compareKey(key, apiKey.key_hash);
      if (isValid) {
        // Check if key is expired
        if (apiKey.expires_at && new Date(apiKey.expires_at) < new Date()) {
          return null;
        }
        return apiKey;
      }
    }
    return null;
  }

  static async revoke(id) {
    const query = `
      UPDATE api_keys
      SET is_revoked = TRUE, revoked_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `;
    const result = await pool.query(query, [id]);
    return result.rows[0];
  }

  static async updateLastUsed(id) {
    const query = `
      UPDATE api_keys
      SET last_used_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    await pool.query(query, [id]);
  }

  static async revokeByAppId(appId) {
    const query = `
      UPDATE api_keys
      SET is_revoked = TRUE, revoked_at = CURRENT_TIMESTAMP
      WHERE app_id = $1 AND is_revoked = FALSE
      RETURNING *
    `;
    const result = await pool.query(query, [appId]);
    return result.rows;
  }
}

module.exports = ApiKey;

