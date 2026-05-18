# ShieldShip - Quick Start Guide

## System Requirements

- **Node.js:** 18.0.0 or higher
- **npm:** 8.0.0 or higher  
- **Docker:** (optional, but recommended)
- **PostgreSQL:** 14+ (can use Docker)
- **Redis:** 6+ (can use Docker)

## Installation Steps

### 1. Clone Repository

```bash
git clone https://github.com/yourusername/shieldship.git
cd shieldship-app
```

### 2. Install Dependencies

```bash
npm install
```

This installs dependencies for the monorepo including both backend and frontend packages.

### 3. Set Up Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and fill in:
- `DATABASE_URL` - PostgreSQL connection string
- `SHOPIFY_API_KEY` - From Shopify Partner Dashboard
- `SHOPIFY_API_SECRET` - From Shopify Partner Dashboard
- `STRIPE_SECRET_KEY` - From Stripe Dashboard
- `JWT_SECRET` - Generate a random string: `openssl rand -hex 32`

### 4. Set Up Database

```bash
# Using Docker (recommended)
docker-compose up postgres redis

# In another terminal, run migrations
npm run db:push
npm run db:migrate

# Optional: Seed with test data
npm run db:seed
```

### 5. Start Development Server

```bash
npm run dev
```

This starts both backend (http://localhost:3001) and frontend (http://localhost:5173).

### 6. Verify Setup

- **Backend:** Visit http://localhost:3001/health
- **Frontend:** Visit http://localhost:5173
- **Database:** pgAdmin at localhost:5050 (if using Docker)

## Common Commands

```bash
# Development
npm run dev              # Start both services
npm run lint            # Check code style
npm run type-check      # TypeScript validation

# Database
npm run db:push         # Push schema changes
npm run db:migrate      # Run migrations
npm run db:studio       # Open Prisma Studio
npm run db:seed         # Seed test data

# Building
npm run build           # Build all packages

# Testing
npm test                # Run test suite
```

## Shopify App Setup

1. Go to [Shopify Partner Dashboard](https://partners.shopify.com)
2. Create a new app
3. Set **App URL** to `http://localhost:3000`
4. Set **Allowed redirect URLs** to:
   - `http://localhost:3000/api/auth/callback`
   - Your production URL

5. Copy API Key and API Secret to `.env`

## Stripe Setup

1. Go to [Stripe Dashboard](https://dashboard.stripe.com)
2. Create test API keys
3. Copy Secret Key to `STRIPE_SECRET_KEY` in `.env`
4. Add webhook endpoint: `http://localhost:3001/api/billing/webhook`

## First Run Checklist

- [ ] Node.js installed (v18+)
- [ ] `.env` file created and filled
- [ ] `npm install` completed
- [ ] Database migrations ran (`npm run db:push`)
- [ ] Both servers running (`npm run dev`)
- [ ] Can access http://localhost:5173
- [ ] Can access http://localhost:3001/health

## Troubleshooting

### Port Already in Use

```bash
# Find process using port 3001 or 5173
lsof -i :3001
lsof -i :5173

# Kill it (replace PID)
kill -9 <PID>
```

### Database Connection Error

```bash
# Check connection string in .env
echo $DATABASE_URL

# Make sure PostgreSQL is running
docker-compose ps postgres

# Restart database
docker-compose restart postgres
```

### Module Not Found Errors

```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

## IDE Setup

### VS Code

Install extensions:
- **ES7+ React/Redux/React-Native snippets**
- **Prisma**
- **Thunder Client** (for API testing)
- **REST Client**

## Next Steps

1. **Create merchant account** - Use Shopify OAuth flow
2. **Configure settings** - Set protection fees and preferences
3. **Test checkout widget** - Add to a test Shopify store
4. **Process test claim** - Submit and approve a claim
5. **Review analytics** - Check dashboard KPIs

## Documentation

- [API Documentation](./docs/api.md)
- [Database Schema](./docs/database.md)
- [Architecture Guide](./docs/architecture.md)

## Support

For issues or questions:
1. Check existing issues on GitHub
2. Review logs: `docker-compose logs backend`
3. Check environment variables
4. Verify database connection

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for instructions on deploying to:
- Railway
- Vercel
- AWS
- DigitalOcean

---

Happy building! 🚀
