const { Pool } = require('pg');
require('dotenv').config();

async function waitForDatabase(maxRetries = 30, delay = 1000) {
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'analytics_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: 1,
    connectionTimeoutMillis: 2000,
  });

  for (let i = 0; i < maxRetries; i++) {
    try {
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      console.log('Database is ready');
      await pool.end();
      return true;
    } catch (error) {
      if (i < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  await pool.end();
  throw new Error('Database connection timeout');
}

if (require.main === module) {
  waitForDatabase()
    .then(() => {
      console.log('Database connection successful');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Database connection failed:', error);
      process.exit(1);
    });
}

module.exports = waitForDatabase;

