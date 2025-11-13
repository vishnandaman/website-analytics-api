const pool = require('../config/database');
const App = require('../models/App');
const ApiKey = require('../models/ApiKey');

async function seed() {
  try {
    console.log('Seeding database...');
    
    // Create a test app
    const app = await App.create({
      name: 'Test App',
      domain: 'https://test.com',
      description: 'Test application',
      user_id: 'test_user_123',
      user_email: 'test@example.com'
    });

    console.log('Created test app:', app.id);

    // Create API key
    const expiryDays = 365;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiryDays);

    const apiKey = await ApiKey.create({
      app_id: app.id,
      expires_at: expiresAt
    });

    console.log('Created API key:', apiKey.api_key);
    console.log('Seeding completed successfully');
  } catch (error) {
    console.error('Seeding error:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seed()
    .then(() => {
      console.log('Seed completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Seed failed:', error);
      process.exit(1);
    });
}

module.exports = seed;

