const ApiKey = require('../models/ApiKey');

async function authenticateApiKey(req, res, next) {
  try {
    // Get API key from header
    const apiKey = req.headers['x-api-key'] || req.headers['api-key'];
    
    if (!apiKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'API key is required. Please provide it in the X-API-Key header.'
      });
    }

    // Find and validate API key
    const validKey = await ApiKey.findValidKey(apiKey);
    
    if (!validKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid or revoked API key.'
      });
    }

    // Attach app info to request
    req.app_id = validKey.app_id;
    req.api_key_id = validKey.id;
    req.user_id = validKey.user_id;

    // Update last used timestamp
    await ApiKey.updateLastUsed(validKey.id);

    next();
  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication failed.'
    });
  }
}

module.exports = {
  authenticateApiKey
};

