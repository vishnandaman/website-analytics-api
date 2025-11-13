# Website Analytics API

Backend API for collecting and analyzing website analytics events. Allows websites and mobile apps to track user interactions, clicks, page views, and device metrics.

## Features

- API key management - Register apps and generate API keys
- Event collection - Collect analytics events from websites/apps
- Analytics endpoints - Get event summaries and user statistics
- Redis caching - Cache frequently accessed data
- Rate limiting - Prevent API abuse
- Swagger docs - Interactive API documentation

## Tech Stack

- Node.js with Express
- PostgreSQL for data storage
- Redis for caching (optional)
- Swagger for API docs
- Jest for testing

## Getting Started

### Prerequisites

- Node.js (v18+)
- PostgreSQL (v15+)
- Redis (optional)

### Installation

1. Clone the repository:
```bash
git clone https://github.com/YOUR_USERNAME/website-analytics-api.git
cd website-analytics-api
```

2. Install dependencies:
```bash
npm install
```

3. Create `.env` file:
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

4. Set up database:
```bash
npm run setup:db
```

5. Start server:
```bash
npm start
```

API will be available at `http://localhost:3000`

## API Documentation

Swagger docs: `http://localhost:3000/api-docs`

## API Endpoints

### Register App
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

### Collect Event
```bash
POST /api/analytics/collect
X-API-Key: your-api-key-here
Content-Type: application/json

{
  "event": "page_view",
  "url": "https://example.com/page",
  "device": "desktop",
  "userId": "user123"
}
```

### Get Event Summary
```bash
GET /api/analytics/event-summary?event=page_view&app_id=APP_ID&user_id=USER_ID
```

### Get User Stats
```bash
GET /api/analytics/user-stats?userId=user123&app_id=APP_ID&user_id=USER_ID
```

Check `/api-docs` for complete API documentation.

## Project Structure

```
src/
├── config/          # Database and Redis config
├── database/        # Schema and migrations
├── models/          # Data models
├── middleware/      # Auth, rate limiting, error handling
├── routes/          # API routes
├── utils/           # Utility functions
├── tests/           # Test files
└── server.js        # Main server file
```

## Database

Main tables:
- `apps` - Registered applications
- `api_keys` - API keys (hashed)
- `events` - Analytics events
- `user_sessions` - User session data

Run migrations:
```bash
npm run migrate
```

## Testing

Run tests:
```bash
npm test
```

## Rate Limiting

- General endpoints: 100 requests per 15 minutes
- Event collection: 1000 requests per minute
- Analytics endpoints: 60 requests per minute

## Caching

Redis is used for caching analytics queries. If Redis is not available, the API works without caching.

## Deployment

### Railway

1. Create account at https://railway.app
2. Create new project from GitHub repo
3. Add PostgreSQL database
4. Set environment variables
5. Deploy

### Render

1. Create account at https://render.com
2. Create new Web Service
3. Connect GitHub repository
4. Add PostgreSQL database
5. Set environment variables
6. Deploy

### Environment Variables

Set these in your deployment platform:
- Database: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- Redis: `REDIS_HOST`, `REDIS_PORT` (optional)
- Security: `JWT_SECRET` (generate random 32+ char string)
- Server: `PORT` (usually auto-set), `NODE_ENV=production`

## Deployment URL

[Add your deployment URL here after deployment]

Example: `https://analytics-api.railway.app`

## Challenges and Solutions

**API Key Authentication**: Validating bcrypt hashed keys can be slow when checking many keys. I limited the query to recent keys and added indexes to improve performance.

**High Volume Events**: Added database indexes on frequently queried fields and implemented Redis caching for analytics queries.

**Database Setup**: Created scripts to automatically create the database and run migrations to simplify setup.

## Future Enhancements

- Google OAuth integration
- Real-time analytics with WebSockets
- Advanced aggregations
- Data retention policies
- Monitoring and logging
- API key regeneration
- Webhooks support
- GraphQL API

## License

MIT

## Contact

For issues or questions, please open an issue on GitHub.
