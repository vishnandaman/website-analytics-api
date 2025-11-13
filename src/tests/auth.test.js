const request = require('supertest');
const app = require('../server');
const pool = require('../config/database');
const App = require('../models/App');
const ApiKey = require('../models/ApiKey');

describe('Auth Endpoints', () => {
  let testApp;
  let testApiKey;

  beforeAll(async () => {
    // Clean up test data
    await pool.query('DELETE FROM events');
    await pool.query('DELETE FROM api_keys');
    await pool.query('DELETE FROM apps');
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('POST /api/auth/register', () => {
    it('should register a new app and generate API key', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test App',
          domain: 'https://test.com',
          description: 'Test description',
          user_id: 'test_user_123',
          user_email: 'test@example.com'
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('app');
      expect(response.body).toHaveProperty('apiKey');
      expect(response.body.app).toHaveProperty('id');
      expect(response.body.apiKey).toHaveProperty('key');
      
      testApp = response.body.app;
      testApiKey = response.body.apiKey;
    });

    it('should return 400 for invalid data', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: '',
          user_id: 'test_user_123',
          user_email: 'invalid-email'
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/auth/api-key', () => {
    it('should get API key metadata', async () => {
      const response = await request(app)
        .get('/api/auth/api-key')
        .query({
          app_id: testApp.id,
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('apiKeys');
      expect(Array.isArray(response.body.apiKeys)).toBe(true);
    });

    it('should return 404 for non-existent app', async () => {
      const response = await request(app)
        .get('/api/auth/api-key')
        .query({
          app_id: 'non-existent-id',
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/auth/revoke', () => {
    it('should revoke API key', async () => {
      // Get API keys first
      const keysResponse = await request(app)
        .get('/api/auth/api-key')
        .query({
          app_id: testApp.id,
          user_id: 'test_user_123'
        });

      const apiKeyId = keysResponse.body.apiKeys[0].id;

      const response = await request(app)
        .post('/api/auth/revoke')
        .send({
          api_key_id: apiKeyId,
          user_id: 'test_user_123',
          app_id: testApp.id
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('message');
    });
  });

  describe('GET /api/auth/apps', () => {
    it('should get all apps for a user', async () => {
      const response = await request(app)
        .get('/api/auth/apps')
        .query({
          user_id: 'test_user_123'
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('apps');
      expect(Array.isArray(response.body.apps)).toBe(true);
    });
  });
});

