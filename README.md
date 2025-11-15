# Website Analytics API

A backend API for collecting and analyzing website analytics events. This project allows websites and mobile apps to track user interactions, clicks, page views, and device metrics.

## Features

- **API Key Management**: Register apps and generate API keys for authentication
- **Event Collection**: Collect analytics events from websites/apps
- **Analytics Endpoints**: Get event summaries and user statistics
- **Redis Caching**: Cache frequently accessed data for better performance
- **Rate Limiting**: Prevent API abuse with configurable rate limits
- **Swagger Documentation**: Interactive API documentation

## Tech Stack

- Node.js with Express
- PostgreSQL for data storage
- Redis for caching (optional)
- Swagger for API documentation
- Jest for testing

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- PostgreSQL (v15 or higher)
- Redis (optional, for caching)

### Installation

1. Clone the repository:
```bash
git clone https://github.com/YOUR_USERNAME/website-analytics-api.git
cd website-analytics-api
```

**Or use the live API:** https://website-analytics-api-vz9t.onrender.com

2. Install dependencies:
```bash
npm install
```

3. Create `.env` file in the root directory:
```env
PORT=3000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_NAME=analytics_db
DB_USER=postgres
DB_PASSWORD=postgres
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=your-secret-key-here-min-32-chars
API_KEY_EXPIRY_DAYS=365
```

4. Set up the database:
```bash
npm run setup:db
```

5. Start the server:
```bash
npm start
```

The API will be available at `http://localhost:3000`

For development with auto-reload:
```bash
npm run dev
```

## API Documentation

**Live API Documentation:** https://website-analytics-api-vz9t.onrender.com/api-docs/

**Local Development:** `http://localhost:3000/api-docs`

## API Endpoints

### Authentication & API Keys

#### Register App
```bash
POST /api/auth/register
Content-Type: application/json

{
  "name": "My Website",
  "domain": "https://example.com",
  "user_id": "user123",
  "user_email": "user@example.com"
}
```

Returns an API key for authentication.

#### Get API Key Info
```bash
GET /api/auth/api-key?app_id=APP_ID&user_id=USER_ID
```

#### Revoke API Key
```bash
POST /api/auth/revoke
Content-Type: application/json

{
  "api_key_id": "key_id",
  "user_id": "user123",
  "app_id": "app_id"
}
```

#### Get User Apps
```bash
GET /api/auth/apps?user_id=USER_ID
```

### Analytics

#### Collect Event
```bash
POST /api/analytics/collect
X-API-Key: your-api-key-here
Content-Type: application/json

{
  "event": "page_view",
  "url": "https://example.com/page",
  "referrer": "https://google.com",
  "device": "desktop",
  "ipAddress": "192.168.1.1",
  "timestamp": "2024-02-20T12:34:56Z",
  "userId": "user123",
  "metadata": {
    "browser": "Chrome",
    "os": "Windows",
    "screenSize": "1920x1080"
  }
}
```

#### Get Event Summary
```bash
GET /api/analytics/event-summary?event=page_view&app_id=APP_ID&user_id=USER_ID&startDate=2024-02-15&endDate=2024-02-20
```

Response:
```json
{
  "event": "page_view",
  "count": 3400,
  "uniqueUsers": 1200,
  "deviceData": {
    "mobile": 2200,
    "desktop": 1200,
    "tablet": 0
  }
}
```

#### Get User Stats
```bash
GET /api/analytics/user-stats?userId=user789&app_id=APP_ID&user_id=USER_ID
```

Response:
```json
{
  "userId": "user789",
  "totalEvents": 150,
  "deviceDetails": {
    "browser": "Chrome",
    "os": "Android",
    "device": "mobile"
  },
  "ipAddress": "192.168.1.1",
  "recentEvents": [...]
}
```

## Project Structure

```
src/
├── config/          # Database and Redis configuration
├── database/        # Schema, migrations, and setup scripts
├── models/          # Data models (App, ApiKey, Event)
├── middleware/      # Auth, rate limiting, error handling
├── routes/          # API routes (auth, analytics)
├── utils/           # Utility functions (cache, validator)
├── tests/           # Test files
└── server.js        # Main server file
```

## Database Schema

Main tables:
- `apps` - Registered applications
- `api_keys` - API keys (hashed for security)
- `events` - Analytics events
- `user_sessions` - User session data

To run migrations manually:
```bash
npm run migrate
```

## Testing

Run tests:
```bash
npm test
```

Run tests with coverage:
```bash
npm test -- --coverage
```

## Rate Limiting

- General endpoints: 100 requests per 15 minutes
- Event collection: 1000 requests per minute
- Analytics endpoints: 60 requests per minute

## Caching

Redis is used for caching analytics queries to improve performance. If Redis is not available, the API will work without caching (no errors thrown).

## Docker

Build the Docker image:
```bash
docker build -t analytics-api .
```

Run the container:
```bash
docker run -p 3000:3000 --env-file .env analytics-api
```

## Deployment

### Railway

1. Create account at https://railway.app
2. Create new project from GitHub repo
3. Add PostgreSQL database service
4. Set environment variables in the service settings
5. Deploy

### Render.com (Recommended)

**Choose: "Web Service"** when creating a new service.

Quick steps:
1. Create account at https://render.com
2. Click "New +" → Choose **"Web Service"**
3. Connect your GitHub repository
4. Configure:
   - Build Command: `npm install`
   - Start Command: `npm run migrate && npm start`
   - Health Check Path: `/health`
5. Add PostgreSQL database (New + → PostgreSQL)
6. Set environment variables (see below)
7. Deploy

### Environment Variables for Deployment

**Required:**
- `DATABASE_URL` - Full PostgreSQL connection string (from Render/Railway database)
- `JWT_SECRET` - Random 32+ character string (generate with `openssl rand -hex 32`)
- `NODE_ENV=production`
- `API_KEY_EXPIRY_DAYS=365`

**Optional:**
- `PORT` - Usually auto-set by platform
- Redis: `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` (if using Redis)

**Note:** The code supports both `DATABASE_URL` (easier) or individual `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` variables.


## Deployment URL

**🌐 Live API:** https://website-analytics-api-vz9t.onrender.com

**📚 API Documentation:** https://website-analytics-api-vz9t.onrender.com/api-docs/

**❤️ Health Check:** https://website-analytics-api-vz9t.onrender.com/health

**✅ Status:** Deployed and running on Render.com

## Challenges Faced and Solutions

1. **API Key Authentication Performance**: 
   - Problem: Validating bcrypt hashed keys was slow when checking many keys
   - Solution: Limited query to recent 1000 keys and added database indexes on frequently queried fields

2. **High Volume Event Storage**:
   - Problem: Need to handle large number of events efficiently
   - Solution: Added database indexes on app_id, event_type, timestamp, and user_id. Also implemented Redis caching for analytics queries

3. **Database Setup**:
   - Problem: Manual database setup was error-prone
   - Solution: Created automated scripts to create database and run migrations

4. **Redis Connection Handling**:
   - Problem: App would crash if Redis was unavailable
   - Solution: Made Redis optional - app works without it, just without caching

## Future Enhancements

- Google OAuth integration for user authentication
- Real-time analytics with WebSockets
- Advanced data aggregations and reporting
- Data retention policies
- Enhanced monitoring and logging
- API key regeneration endpoint
- Webhooks support for event notifications
- GraphQL API option

## License

MIT

## Contact

For issues or questions, please open an issue on GitHub.
