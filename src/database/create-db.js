const { Client } = require('pg');
require('dotenv').config();

async function createDatabase() {
  const adminClient = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: 'postgres',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  });

  const dbName = process.env.DB_NAME || 'analytics_db';

  try {
    await adminClient.connect();

    const checkDbQuery = `SELECT 1 FROM pg_database WHERE datname = $1`;
    const result = await adminClient.query(checkDbQuery, [dbName]);

    if (result.rows.length === 0) {
      console.log(`Creating database: ${dbName}...`);
      await adminClient.query(`CREATE DATABASE ${dbName}`);
      console.log(`Database ${dbName} created successfully`);
    } else {
      console.log(`Database ${dbName} already exists`);
    }

    await adminClient.end();
    return true;
  } catch (error) {
    if (error.message.includes('already exists')) {
      console.log(`Database ${dbName} already exists`);
      await adminClient.end();
      return true;
    }
    
    console.error('Error creating database:', error.message);
    await adminClient.end();
    throw error;
  }
}

if (require.main === module) {
  createDatabase()
    .then(() => {
      console.log('Database setup completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Database setup failed:', error);
      process.exit(1);
    });
}

module.exports = createDatabase;

