const express = require('express');
const router = express.Router();
const App = require('../models/App');
const ApiKey = require('../models/ApiKey');
const { validateRegisterData } = require('../utils/validator');
require('dotenv').config();

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new app and generate API key
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - user_id
 *               - user_email
 *             properties:
 *               name:
 *                 type: string
 *                 example: My Website
 *               domain:
 *                 type: string
 *                 example: https://example.com
 *               description:
 *                 type: string
 *                 example: My website description
 *               user_id:
 *                 type: string
 *                 example: google_user_123
 *               user_email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *     responses:
 *       201:
 *         description: App registered successfully
 *       400:
 *         description: Validation error
 */
router.post('/register', async (req, res, next) => {
  try {
    const { name, domain, description, user_id, user_email } = req.body;

    // Validate input
    const validation = validateRegisterData({
      name,
      domain,
      user_id,
      user_email
    });

    if (!validation.isValid) {
      return res.status(400).json({
        error: 'Validation Error',
        message: validation.errors.join(', ')
      });
    }

    // Create app
    const app = await App.create({
      name,
      domain,
      description,
      user_id,
      user_email
    });

    // Generate API key with expiration
    const expiryDays = parseInt(process.env.API_KEY_EXPIRY_DAYS) || 365;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiryDays);

    const apiKeyData = await ApiKey.create({
      app_id: app.id,
      expires_at: expiresAt
    });

    res.status(201).json({
      message: 'App registered successfully',
      app: {
        id: app.id,
        name: app.name,
        domain: app.domain,
        created_at: app.created_at
      },
      apiKey: {
        key: apiKeyData.api_key,
        expires_at: apiKeyData.expires_at
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/auth/api-key:
 *   get:
 *     summary: Get API key for an app
 *     tags: [Auth]
 *     parameters:
 *       - in: query
 *         name: app_id
 *         required: true
 *         schema:
 *           type: string
 *         example: xyz123
 *       - in: query
 *         name: user_id
 *         required: true
 *         schema:
 *           type: string
 *         example: user123
 *     responses:
 *       200:
 *         description: API key metadata
 *       400:
 *         description: Bad request
 *       404:
 *         description: Not found
 */
router.get('/api-key', async (req, res, next) => {
  try {
    const { app_id, user_id } = req.query;

    if (!app_id || !user_id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'app_id and user_id are required'
      });
    }

    // Verify app belongs to user
    const app = await App.findById(app_id);
    if (!app || app.user_id !== user_id) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'App not found or access denied'
      });
    }

    // Get API keys for the app
    const apiKeys = await ApiKey.findByAppId(app_id);
    
    // Return metadata only (not the actual key for security)
    res.json({
      app_id,
      apiKeys: apiKeys.map(key => ({
        id: key.id,
        expires_at: key.expires_at,
        created_at: key.created_at,
        revoked_at: key.revoked_at,
        is_revoked: key.is_revoked,
        last_used_at: key.last_used_at
      }))
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/auth/revoke:
 *   post:
 *     summary: Revoke API key
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - api_key_id
 *               - user_id
 *             properties:
 *               api_key_id:
 *                 type: string
 *                 example: key_123
 *               user_id:
 *                 type: string
 *                 example: user123
 *     responses:
 *       200:
 *         description: API key revoked successfully
 *       400:
 *         description: Bad request
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found
 */
router.post('/revoke', async (req, res, next) => {
  try {
    const { api_key_id, user_id, app_id } = req.body;

    if (!api_key_id || !user_id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'api_key_id and user_id are required'
      });
    }

    // Get API keys for the app (if app_id provided) or find by api_key_id
    let apiKey;
    if (app_id) {
      const apiKeys = await ApiKey.findByAppId(app_id);
      apiKey = apiKeys.find(k => k.id === api_key_id);
    } else {
      // We need to find the API key first - this requires a different approach
      // For now, we'll require app_id
      return res.status(400).json({
        error: 'Bad Request',
        message: 'app_id is required'
      });
    }

    if (!apiKey) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'API key not found'
      });
    }

    // Verify app belongs to user
    const app = await App.findById(apiKey.app_id);
    if (!app || app.user_id !== user_id) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Access denied'
      });
    }

    // Revoke the key
    await ApiKey.revoke(api_key_id);

    res.json({
      message: 'API key revoked successfully',
      api_key_id
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/auth/apps:
 *   get:
 *     summary: Get all apps for a user
 *     tags: [Auth]
 *     parameters:
 *       - in: query
 *         name: user_id
 *         required: true
 *         schema:
 *           type: string
 *         example: user123
 *     responses:
 *       200:
 *         description: List of apps
 *       400:
 *         description: Bad request
 */
router.get('/apps', async (req, res, next) => {
  try {
    const { user_id } = req.query;

    if (!user_id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'user_id is required'
      });
    }

    const apps = await App.findByUserId(user_id);
    res.json({
      apps
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

