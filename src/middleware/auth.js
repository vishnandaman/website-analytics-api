const ApiKey = require('../models/ApiKey');

async function authenticateApiKey(req, res, next) {
  try {
    const apiKey = req.headers['x-api-key'] || req.headers['api-key'];
    
    if (!apiKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'API key required in X-API-Key header'
      });
    }

    const validKey = await ApiKey.findValidKey(apiKey);
    
    if (!validKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid API key'
      });
    }

    req.app_id = validKey.app_id;
    req.api_key_id = validKey.id;
    req.user_id = validKey.user_id;

    await ApiKey.updateLastUsed(validKey.id);
    next();
  } catch (error) {
    console.error('Auth error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication failed'
    });
  }
}

module.exports = { authenticateApiKey };

