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
 *     summary: Register new app
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, user_id, user_email]
 *             properties:
 *               name: { type: string }
 *               domain: { type: string }
 *               user_id: { type: string }
 *               user_email: { type: string }
 *     responses:
 *       201: { description: Success }
 */
router.post('/register', async (req, res, next) => {
  try {
    const { name, domain, description, user_id, user_email } = req.body;

    const validation = validateRegisterData({ name, domain, user_id, user_email });
    if (!validation.isValid) {
      return res.status(400).json({
        error: 'Validation Error',
        message: validation.errors.join(', ')
      });
    }

    const app = await App.create({ name, domain, description, user_id, user_email });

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
 *     summary: Get API key info
 *     tags: [Auth]
 *     parameters:
 *       - in: query
 *         name: app_id
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: user_id
 *         required: true
 *         schema: { type: string }
 */
router.get('/api-key', async (req, res, next) => {
  try {
    const { app_id, user_id } = req.query;

    if (!app_id || !user_id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'app_id and user_id required'
      });
    }

    const app = await App.findById(app_id);
    if (!app || app.user_id !== user_id) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'App not found'
      });
    }

    const apiKeys = await ApiKey.findByAppId(app_id);
    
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
 *             required: [api_key_id, user_id, app_id]
 */
router.post('/revoke', async (req, res, next) => {
  try {
    const { api_key_id, user_id, app_id } = req.body;

    if (!api_key_id || !user_id || !app_id) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'api_key_id, user_id and app_id required'
      });
    }

    const apiKeys = await ApiKey.findByAppId(app_id);
    const apiKey = apiKeys.find(k => k.id === api_key_id);

    if (!apiKey) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'API key not found'
      });
    }

    const app = await App.findById(apiKey.app_id);
    if (!app || app.user_id !== user_id) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Access denied'
      });
    }

    await ApiKey.revoke(api_key_id);

    res.json({
      message: 'API key revoked',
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
 *     summary: Get user apps
 *     tags: [Auth]
 *     parameters:
 *       - in: query
 *         name: user_id
 *         required: true
 */
router.get('/apps', async (req, res, next) => {
  try {
    const { user_id } = req.query;
    if (!user_id) {
      return res.status(400).json({ error: 'Bad Request', message: 'user_id required' });
    }
    const apps = await App.findByUserId(user_id);
    res.json({ apps });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

