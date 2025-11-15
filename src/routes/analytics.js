const express = require('express');
const router = express.Router();
const Event = require('../models/Event');
const App = require('../models/App');
const { validateEventData } = require('../utils/validator');
const { authenticateApiKey } = require('../middleware/auth');
const Cache = require('../utils/cache');
const { eventCollectionLimiter, analyticsLimiter } = require('../middleware/rateLimiter');

/**
 * @swagger
 * /api/analytics/collect:
 *   post:
 *     summary: Collect event
 *     tags: [Analytics]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [event]
 */
router.post('/collect', eventCollectionLimiter, authenticateApiKey, async (req, res, next) => {
  try {
    const {
      event,
      url,
      referrer,
      device,
      ipAddress,
      timestamp,
      metadata,
      userId
    } = req.body;

    const validation = validateEventData({ event, url, referrer, device, ipAddress, timestamp });
    if (!validation.isValid) {
      return res.status(400).json({
        error: 'Validation Error',
        message: validation.errors.join(', ')
      });
    }

    const userAgent = req.headers['user-agent'] || '';
    const browser = metadata?.browser || extractBrowser(userAgent);
    const os = metadata?.os || extractOS(userAgent);
    const screenSize = metadata?.screenSize || '';
    const ip = ipAddress || req.ip || req.connection.remoteAddress;

    const eventData = await Event.create({
      app_id: req.app_id,
      api_key_id: req.api_key_id,
      event_type: event,
      url,
      referrer,
      device: device || 'unknown',
      ip_address: ip,
      user_id: userId || `anonymous_${ip}`,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      browser,
      os,
      screen_size: screenSize,
      user_agent: userAgent,
      metadata: metadata || {}
    });

    await Cache.del(Cache.generateKey('event_summary', req.app_id, event));

    res.status(201).json({
      message: 'Event collected successfully',
      event_id: eventData.id
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/analytics/event-summary:
 *   get:
 *     summary: Get event summary
 *     tags: [Analytics]
 *     parameters:
 *       - in: query
 *         name: event
 *         required: true
 *       - in: query
 *         name: startDate
 *       - in: query
 *         name: endDate
 *       - in: query
 *         name: app_id
 *       - in: query
 *         name: user_id
 */
router.get('/event-summary', analyticsLimiter, async (req, res, next) => {
  try {
    const { event, startDate, endDate, app_id, user_id } = req.query;

    if (!event) {
      return res.status(400).json({ error: 'Bad Request', message: 'event required' });
    }

    let appIds = [];
    if (app_id) {
      const app = await App.findById(app_id);
      if (!app || (user_id && app.user_id !== user_id)) {
        return res.status(404).json({ error: 'Not Found', message: 'App not found' });
      }
      appIds = [app_id];
    } else if (user_id) {
      const apps = await App.findByUserId(user_id);
      appIds = apps.map(app => app.id);
    } else {
      return res.status(400).json({ error: 'Bad Request', message: 'app_id or user_id required' });
    }

    if (appIds.length === 0) {
      return res.json({
        event,
        count: 0,
        uniqueUsers: 0,
        deviceData: { mobile: 0, desktop: 0, tablet: 0 }
      });
    }

    const cacheKey = Cache.generateKey('event_summary', appIds.join(','), event, startDate || '', endDate || '');
    const cached = await Cache.get(cacheKey);
    if (cached) return res.json(cached);

    const summary = await Event.getEventSummary(
      appIds,
      event,
      startDate ? new Date(startDate) : null,
      endDate ? new Date(endDate) : null
    );

    const response = {
      event,
      count: parseInt(summary?.count || 0),
      uniqueUsers: parseInt(summary?.unique_users || 0),
      deviceData: {
        mobile: parseInt(summary?.mobile_users || 0),
        desktop: parseInt(summary?.desktop_users || 0),
        tablet: parseInt(summary?.tablet_users || 0)
      }
    };

    await Cache.set(cacheKey, response, 300);

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/analytics/user-stats:
 *   get:
 *     summary: Get user stats
 *     tags: [Analytics]
 *     parameters:
 *       - in: query
 *         name: userId
 *         required: true
 *       - in: query
 *         name: app_id
 *       - in: query
 *         name: user_id
 */
router.get('/user-stats', analyticsLimiter, async (req, res, next) => {
  try {
    const { userId, app_id, user_id } = req.query;

    if (!userId) {
      return res.status(400).json({ error: 'Bad Request', message: 'userId required' });
    }

    let appIds = [];
    if (app_id) {
      const app = await App.findById(app_id);
      if (!app || (user_id && app.user_id !== user_id)) {
        return res.status(404).json({ error: 'Not Found', message: 'App not found' });
      }
      appIds = [app_id];
    } else if (user_id) {
      const apps = await App.findByUserId(user_id);
      appIds = apps.map(app => app.id);
    } else {
      return res.status(400).json({ error: 'Bad Request', message: 'app_id or user_id required' });
    }

    if (appIds.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'No data found' });
    }

    const cacheKey = Cache.generateKey('user_stats', appIds.join(','), userId);
    const cached = await Cache.get(cacheKey);
    if (cached) return res.json(cached);

    const stats = await Event.getUserStats(appIds, userId);
    if (!stats) {
      return res.status(404).json({ error: 'Not Found', message: 'No data found' });
    }

    const recentEvents = await Event.getRecentEvents(appIds, userId, 10);

    const response = {
      userId: stats.user_id,
      totalEvents: parseInt(stats.total_events || 0),
      deviceDetails: {
        browser: stats.browser || 'Unknown',
        os: stats.os || 'Unknown',
        device: stats.device || 'Unknown'
      },
      ipAddress: stats.ip_address,
      recentEvents: recentEvents.map(e => ({
        event: e.event_type,
        url: e.url,
        timestamp: e.timestamp,
        device: e.device
      }))
    };

    await Cache.set(cacheKey, response, 120);

    res.json(response);
  } catch (error) {
    next(error);
  }
});

// Extract browser from user agent
function extractBrowser(userAgent) {
  if (!userAgent) return 'Unknown';
  if (userAgent.includes('Chrome')) return 'Chrome';
  if (userAgent.includes('Firefox')) return 'Firefox';
  if (userAgent.includes('Safari')) return 'Safari';
  if (userAgent.includes('Edge')) return 'Edge';
  return 'Unknown';
}

// Extract OS from user agent
function extractOS(userAgent) {
  if (!userAgent) return 'Unknown';
  if (userAgent.includes('Windows')) return 'Windows';
  if (userAgent.includes('Mac')) return 'macOS';
  if (userAgent.includes('Linux')) return 'Linux';
  if (userAgent.includes('Android')) return 'Android';
  if (userAgent.includes('iOS')) return 'iOS';
  return 'Unknown';
}

module.exports = router;

