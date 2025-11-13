const request = require('supertest');
const app = require('../server');
const pool = require('../config/database');
const App = require('../models/App');
const ApiKey = require('../models/ApiKey');
const Event = require('../models/Event');

describe('Analytics Endpoints', () => {
  let testApp;
  let testApiKey;

  beforeAll(async () => {
    // Clean up test data
    await pool.query('DELETE FROM events');
    await pool.query('DELETE FROM api_keys');
    await pool.query('DELETE FROM apps');

    // Create test app and API key
    testApp = await App.create({
      name: 'Test App',
      domain: 'https://test.com',
      description: 'Test description',
      user_id: 'test_user_123',
      user_email: 'test@example.com'
    });

    const expiryDays = 365;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiryDays);

    const apiKeyData = await ApiKey.create({
      app_id: testApp.id,
      expires_at: expiresAt
    });

    testApiKey = apiKeyData.api_key;
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('POST /api/analytics/collect', () => {
    it('should collect analytics event', async () => {
      const response = await request(app)
        .post('/api/analytics/collect')
        .set('X-API-Key', testApiKey)
        .send({
          event: 'login_form_cta_click',
          url: 'https://test.com/page',
          referrer: 'https://google.com',
          device: 'mobile',
          ipAddress: '192.168.1.1',
          timestamp: '2024-02-20T12:34:56Z',
          userId: 'user789',
          metadata: {
            browser: 'Chrome',
            os: 'Android',
            screenSize: '1080x1920'
          }
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('event_id');
    });

    it('should return 401 without API key', async () => {
      const response = await request(app)
        .post('/api/analytics/collect')
        .send({
          event: 'login_form_cta_click',
          url: 'https://test.com/page'
        });

      expect(response.status).toBe(401);
    });

    it('should return 400 for invalid event data', async () => {
      const response = await request(app)
        .post('/api/analytics/collect')
        .set('X-API-Key', testApiKey)
        .send({
          event: '',
          url: 'invalid-url'
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/analytics/event-summary', () => {
    it('should get event summary', async () => {
      // First, create some events
      await Event.create({
        app_id: testApp.id,
        api_key_id: null,
        event_type: 'login_form_cta_click',
        url: 'https://test.com/page',
        referrer: 'https://google.com',
        device: 'mobile',
        ip_address: '192.168.1.1',
        user_id: 'user789',
        timestamp: new Date(),
        browser: 'Chrome',
        os: 'Android',
        screen_size: '1080x1920',
        user_agent: 'Mozilla/5.0',
        metadata: {}
      });

      const response = await request(app)
        .get('/api/analytics/event-summary')
        .query({
          event: 'login_form_cta_click',
          app_id: testApp.id,
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('event');
      expect(response.body).toHaveProperty('count');
      expect(response.body).toHaveProperty('uniqueUsers');
      expect(response.body).toHaveProperty('deviceData');
    });

    it('should return 400 without event parameter', async () => {
      const response = await request(app)
        .get('/api/analytics/event-summary')
        .query({
          app_id: testApp.id,
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/analytics/user-stats', () => {
    it('should get user stats', async () => {
      const response = await request(app)
        .get('/api/analytics/user-stats')
        .query({
          userId: 'user789',
          app_id: testApp.id,
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('userId');
      expect(response.body).toHaveProperty('totalEvents');
      expect(response.body).toHaveProperty('deviceDetails');
    });

    it('should return 400 without userId parameter', async () => {
      const response = await request(app)
        .get('/api/analytics/user-stats')
        .query({
          app_id: testApp.id,
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(400);
    });
  });
});

