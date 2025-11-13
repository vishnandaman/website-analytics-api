const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class Event {
  static async create(data) {
    const {
      app_id,
      api_key_id,
      event_type,
      url,
      referrer,
      device,
      ip_address,
      user_id,
      timestamp,
      browser,
      os,
      screen_size,
      user_agent,
      metadata
    } = data;

    const query = `
      INSERT INTO events (
        app_id, api_key_id, event_type, url, referrer, device,
        ip_address, user_id, timestamp, browser, os, screen_size,
        user_agent, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `;

    const values = [
      app_id,
      api_key_id,
      event_type,
      url,
      referrer,
      device,
      ip_address,
      user_id,
      timestamp || new Date(),
      browser,
      os,
      screen_size,
      user_agent,
      JSON.stringify(metadata || {})
    ];

    const result = await pool.query(query, values);
    
    // Update user session
    if (user_id) {
      await this.updateUserSession(app_id, user_id, {
        ip_address,
        device,
        browser,
        os
      });
    }

    return result.rows[0];
  }

  static async updateUserSession(appId, userId, data) {
    const { ip_address, device, browser, os } = data;
    
    const query = `
      INSERT INTO user_sessions (app_id, user_id, ip_address, device, browser, os, event_count)
      VALUES ($1, $2, $3, $4, $5, $6, 1)
      ON CONFLICT (app_id, user_id)
      DO UPDATE SET
        last_seen = CURRENT_TIMESTAMP,
        event_count = user_sessions.event_count + 1,
        ip_address = COALESCE(EXCLUDED.ip_address, user_sessions.ip_address),
        device = COALESCE(EXCLUDED.device, user_sessions.device),
        browser = COALESCE(EXCLUDED.browser, user_sessions.browser),
        os = COALESCE(EXCLUDED.os, user_sessions.os)
    `;

    await pool.query(query, [appId, userId, ip_address, device, browser, os]);
  }

  static async getEventSummary(appIds, eventType, startDate, endDate) {
    // Handle empty array
    if (!appIds || appIds.length === 0) {
      return null;
    }

    let query = `
      SELECT
        event_type,
        COUNT(*) as count,
        COUNT(DISTINCT user_id) as unique_users,
        COUNT(DISTINCT CASE WHEN device = 'mobile' THEN user_id END) as mobile_users,
        COUNT(DISTINCT CASE WHEN device = 'desktop' THEN user_id END) as desktop_users,
        COUNT(DISTINCT CASE WHEN device = 'tablet' THEN user_id END) as tablet_users
      FROM events
      WHERE app_id = ANY($1) AND event_type = $2
    `;

    const values = [appIds, eventType];
    let paramIndex = 3;

    if (startDate) {
      query += ` AND timestamp >= $${paramIndex}`;
      values.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      query += ` AND timestamp <= $${paramIndex}`;
      values.push(endDate);
      paramIndex++;
    }

    query += ' GROUP BY event_type';

    const result = await pool.query(query, values);
    return result.rows[0] || null;
  }

  static async getUserStats(appIds, userId) {
    // Handle empty array
    if (!appIds || appIds.length === 0) {
      return null;
    }

    const query = `
      SELECT
        user_id,
        COUNT(*) as total_events,
        MAX(ip_address) as ip_address,
        MAX(browser) as browser,
        MAX(os) as os,
        MAX(device) as device
      FROM events
      WHERE app_id = ANY($1) AND user_id = $2
      GROUP BY user_id
    `;

    const result = await pool.query(query, [appIds, userId]);
    return result.rows[0] || null;
  }

  static async getRecentEvents(appIds, userId, limit = 10) {
    // Handle empty array
    if (!appIds || appIds.length === 0) {
      return [];
    }

    const query = `
      SELECT event_type, url, timestamp, device, browser, os
      FROM events
      WHERE app_id = ANY($1) AND user_id = $2
      ORDER BY timestamp DESC
      LIMIT $3
    `;

    const result = await pool.query(query, [appIds, userId, limit]);
    return result.rows || [];
  }
}

module.exports = Event;

