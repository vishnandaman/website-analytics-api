const validator = require('validator');

function validateEventData(data) {
  const errors = [];

  if (!data.event || typeof data.event !== 'string') {
    errors.push('event is required and must be a string');
  }

  if (data.url && !validator.isURL(data.url, { require_protocol: true })) {
    errors.push('url must be a valid URL');
  }

  if (data.referrer && !validator.isURL(data.referrer, { require_protocol: true })) {
    errors.push('referrer must be a valid URL');
  }

  if (data.device && !['mobile', 'desktop', 'tablet'].includes(data.device)) {
    errors.push('device must be one of: mobile, desktop, tablet');
  }

  if (data.ipAddress && !validator.isIP(data.ipAddress)) {
    errors.push('ipAddress must be a valid IP address');
  }

  if (data.timestamp && !validator.isISO8601(data.timestamp)) {
    errors.push('timestamp must be a valid ISO 8601 date string');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

function validateRegisterData(data) {
  const errors = [];

  if (!data.name || typeof data.name !== 'string' || data.name.trim().length === 0) {
    errors.push('name is required and must be a non-empty string');
  }

  if (data.domain && !validator.isURL(data.domain, { require_protocol: true })) {
    errors.push('domain must be a valid URL');
  }

  if (!data.user_id || typeof data.user_id !== 'string') {
    errors.push('user_id is required');
  }

  if (!data.user_email || !validator.isEmail(data.user_email)) {
    errors.push('user_email is required and must be a valid email');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

module.exports = {
  validateEventData,
  validateRegisterData
};

