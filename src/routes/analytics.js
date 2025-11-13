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
 *     summary: Collect analytics event
 *     tags: [Analytics]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - event
 *             properties:
 *               event:
 *                 type: string
 *                 example: login_form_cta_click
 *               url:
 *                 type: string
 *                 example: https://example.com/page
 *               referrer:
 *                 type: string
 *                 example: https://google.com
 *               device:
 *                 type: string
 *                 enum: [mobile, desktop, tablet]
 *                 example: mobile
 *               ipAddress:
 *                 type: string
 *                 example: 192.168.1.1
 *               timestamp:
 *                 type: string
 *                 format: date-time
 *                 example: 2024-02-20T12:34:56Z
 *               userId:
 *                 type: string
 *                 example: user789
 *               metadata:
 *                 type: object
 *                 properties:
 *                   browser:
 *                     type: string
 *                     example: Chrome
 *                   os:
 *                     type: string
 *                     example: Android
 *                   screenSize:
 *                     type: string
 *                     example: 1080x1920
 *     responses:
 *       201:
 *         description: Event collected successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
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

    // Validate event data
    const validation = validateEventData({
      event,
      url,
      referrer,
      device,
      ipAddress,
      timestamp
    });

    if (!validation.isValid) {
      return res.status(400).json({
        error: 'Validation Error',
        message: validation.errors.join(', ')
      });
    }

    // Extract user agent info
    const userAgent = req.headers['user-agent'] || '';
    const browser = metadata?.browser || extractBrowser(userAgent);
    const os = metadata?.os || extractOS(userAgent);
    const screenSize = metadata?.screenSize || '';

    // Get IP from request if not provided
    const ip = ipAddress || req.ip || req.connection.remoteAddress;

    // Create event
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

    // Invalidate relevant cache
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
 *         schema:
 *           type: string
 *         example: login_form_cta_click
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         example: 2024-02-15
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         example: 2024-02-20
 *       - in: query
 *         name: app_id
 *         schema:
 *           type: string
 *         example: xyz123
 *       - in: query
 *         name: user_id
 *         schema:
 *           type: string
 *         example: user123
 *     responses:
 *       200:
 *         description: Event summary
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 event:
 *                   type: string
 *                 count:
 *                   type: number
 *                 uniqueUsers:
 *                   type: number
 *                 deviceData:
 *                   type: object
 *                   properties:
 *                     mobile:
 *                       type: number
 *                     desktop:
 *                       type: number
 *                     tablet:
 *                       type: number
 *       400:
 *         description: Bad request
 */
router.get('/event-summary', analyticsLimiter, async (req, res, next) => {
  try {
    const { event, startDate, endDate, app_id, user_id } = req.query;

    if (!event) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'event parameter is required'
      });
    }

    // Get app IDs to query
    let appIds = [];
    if (app_id) {
      // Verify app belongs to user
      const app = await App.findById(app_id);
      if (!app || (user_id && app.user_id !== user_id)) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'App not found or access denied'
        });
      }
      appIds = [app_id];
    } else if (user_id) {
      // Get all apps for user
      const apps = await App.findByUserId(user_id);
      appIds = apps.map(app => app.id);
    } else {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Either app_id or user_id is required'
      });
    }

    if (appIds.length === 0) {
      return res.json({
        event,
        count: 0,
        uniqueUsers: 0,
        deviceData: {
          mobile: 0,
          desktop: 0,
          tablet: 0
        }
      });
    }

    // Check cache
    const cacheKey = Cache.generateKey(
      'event_summary',
      appIds.join(','),
      event,
      startDate || '',
      endDate || ''
    );
    const cached = await Cache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    // Query database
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

    // Cache for 5 minutes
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
 *         schema:
 *           type: string
 *         example: user789
 *       - in: query
 *         name: app_id
 *         schema:
 *           type: string
 *         example: xyz123
 *       - in: query
 *         name: user_id
 *         schema:
 *           type: string
 *         example: user123
 *     responses:
 *       200:
 *         description: User stats
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 userId:
 *                   type: string
 *                 totalEvents:
 *                   type: number
 *                 deviceDetails:
 *                   type: object
 *                   properties:
 *                     browser:
 *                       type: string
 *                     os:
 *                       type: string
 *                     device:
 *                       type: string
 *                 ipAddress:
 *                   type: string
 *                 recentEvents:
 *                   type: array
 *                   items:
 *                     type: object
 *       400:
 *         description: Bad request
 *       404:
 *         description: Not found
 */
router.get('/user-stats', analyticsLimiter, async (req, res, next) => {
  try {
    const { userId, app_id, user_id } = req.query;

    if (!userId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'userId parameter is required'
      });
    }

    // Get app IDs to query
    let appIds = [];
    if (app_id) {
      // Verify app belongs to user
      const app = await App.findById(app_id);
      if (!app || (user_id && app.user_id !== user_id)) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'App not found or access denied'
        });
      }
      appIds = [app_id];
    } else if (user_id) {
      // Get all apps for user
      const apps = await App.findByUserId(user_id);
      appIds = apps.map(app => app.id);
    } else {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Either app_id or user_id is required'
      });
    }

    if (appIds.length === 0) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'No data found for this user'
      });
    }

    // Check cache
    const cacheKey = Cache.generateKey('user_stats', appIds.join(','), userId);
    const cached = await Cache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    // Query database
    const stats = await Event.getUserStats(appIds, userId);
    
    if (!stats) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'No data found for this user'
      });
    }

    // Get recent events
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

    // Cache for 2 minutes
    await Cache.set(cacheKey, response, 120);

    res.json(response);
  } catch (error) {
    next(error);
  }
});

// Helper functions to extract browser and OS from user agent
function extractBrowser(userAgent) {
  if (!userAgent) return 'Unknown';
  if (userAgent.includes('Chrome')) return 'Chrome';
  if (userAgent.includes('Firefox')) return 'Firefox';
  if (userAgent.includes('Safari')) return 'Safari';
  if (userAgent.includes('Edge')) return 'Edge';
  if (userAgent.includes('Opera')) return 'Opera';
  return 'Unknown';
}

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

