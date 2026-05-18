# ShieldShip-Shipping Protection SaaS

Shipping protection platform for Shopify merchants. Enable customers to protect their orders with one click.

## Tech Stack

**Backend:**
- Node.js + Fastify
- PostgreSQL + Prisma ORM
- Redis + BullMQ for job queues
- Stripe for billing

**Frontend:**
- React + Remix
- TypeScript
- Tailwind CSS + Radix UI
- TanStack Query
- Zustand state management

## Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- PostgreSQL 14+
- Redis

### Setup (Docker)

```bash
# Clone repo
git clone https://github.com/rahmanabdur1/shieldship-app
cd shieldship-app

# Copy environment
cp .env.example .env

# Start services
docker-compose up

# In another terminal, run migrations
docker-compose exec backend npm run db:push
```

### Setup (Local)

```bash
# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your settings

# Setup database
npm run db:push

# Run migrations
npm run db:migrate

# Start development
npm run dev
```

## Project Structure

```
shieldship-app/
├── packages/
│   ├── backend/
│   │   ├── src/
│   │   │   ├── modules/           # Feature modules
│   │   │   │   ├── auth/
│   │   │   │   ├── claims/
│   │   │   │   ├── orders/
│   │   │   │   ├── webhooks/
│   │   │   │   ├── analytics/
│   │   │   │   ├── billing/
│   │   │   │   └── admin/
│   │   │   ├── services/          # Business logic
│   │   │   ├── jobs/              # BullMQ workers
│   │   │   ├── utils/             # Helpers
│   │   │   ├── config/            # Configuration
│   │   │   └── server.ts          # Entry point
│   │   ├── prisma/
│   │   │   └── schema.prisma      # Database schema
│   │   └── Dockerfile
│   │
│   └── frontend/
│       ├── app/
│       │   ├── routes/            # Remix routes
│       │   ├── components/        # React components
│       │   ├── hooks/             # Custom hooks
│       │   ├── services/          # API clients
│       │   ├── stores/            # Zustand stores
│       │   └── root.tsx
│       ├── public/
│       └── Dockerfile
│
├── docker-compose.yml
├── package.json
└── .env.example
```

## API Documentation

### Authentication

All authenticated endpoints require JWT token in `Authorization: Bearer <token>` header.

#### POST `/api/auth/install`
Initiate Shopify OAuth flow

#### POST `/api/auth/callback`
OAuth callback handler

#### POST `/api/auth/verify`
Verify JWT token

#### GET `/api/auth/me`
Get current merchant info (requires auth)

### Claims

#### POST `/api/claims`
Create new claim (requires auth)

Request body:
```json
{
  "orderProtectionId": "string",
  "issueType": "lost|stolen|damaged",
  "description": "string",
  "claimAmount": 123.45
}
```

#### GET `/api/claims`
List claims (requires auth)

Query params:
- `status`: Filter by status
- `page`: Page number (default: 1)
- `limit`: Results per page (default: 20)

#### GET `/api/claims/:claimId`
Get claim details (requires auth)

#### PATCH `/api/claims/:claimId`
Update claim status (requires auth)

Request body:
```json
{
  "status": "submitted|review|approved|rejected|paid",
  "reviewedBy": "admin@example.com",
  "note": "Optional admin note"
}
```

### Orders

#### POST `/api/orders`
Create protected order (requires auth)

Request body:
```json
{
  "shopifyOrderId": "string",
  "shopifyOrderNumber": 123,
  "customerEmail": "customer@example.com",
  "customerName": "John Doe",
  "orderTotal": 99.99,
  "protectionOpted": true,
  "trackingNumber": "TRACK123",
  "carrier": "FedEx"
}
```

#### GET `/api/orders`
List orders (requires auth)

Query params:
- `status`: Filter by status
- `page`: Page number
- `limit`: Results per page

### Analytics

#### GET `/api/analytics/overview`
Dashboard KPIs (requires auth)

Response:
```json
{
  "totalOrders": 123,
  "protectedOrders": 45,
  "optInRate": 36.6,
  "totalClaims": 12,
  "approvedClaims": 10,
  "approvalRate": 83.3,
  "totalRevenue": 299.99,
  "totalClaimPayouts": 150.00,
  "profit": 149.99
}
```

#### GET `/api/analytics/revenue`
Revenue over time (requires auth)

Query params:
- `days`: Number of days (default: 30)

#### GET `/api/analytics/claims-by-status`
Claims distribution (requires auth)

#### GET `/api/analytics/fraud-alerts`
Recent fraud alerts (requires auth)

### Admin

#### POST `/api/admin/login`
Admin login

Request body:
```json
{
  "email": "admin@example.com",
  "password": "password"
}
```

#### GET `/api/admin/merchants`
List merchants (requires admin auth)

#### GET `/api/admin/merchants/:merchantId`
Get merchant details (requires admin auth)

#### PATCH `/api/admin/merchants/:merchantId/deactivate`
Deactivate merchant (requires admin auth)

#### GET `/api/admin/analytics`
Global platform analytics (requires admin auth)

#### GET `/api/admin/fraud-alerts`
All fraud alerts (requires admin auth)

## Database Schema

### Key Tables

**Merchant** - Shopify merchant account
**ShippingProtectionOrder** - Protected order record
**ProtectionClaim** - Customer claim
**ClaimEvidence** - Proof files for claims
**BillingAccount** - Stripe subscription data
**FraudAlert** - Fraud detection alerts
**WebhookEvent** - Shopify webhook logs
**AdminUser** - Internal admin accounts

See `packages/backend/prisma/schema.prisma` for full schema.

## Development

### Run Tests

```bash
cd packages/backend
npm test

cd ../frontend
npm test
```

### Type Checking

```bash
npm run type-check
```

### Linting

```bash
npm run lint
```

### Code Formatting

```bash
npm run format
```

## Environment Variables

See `.env.example` for all available options:

- **APP_URL** - Public app URL
- **DATABASE_URL** - PostgreSQL connection string
- **SHOPIFY_API_KEY/SECRET** - Shopify app credentials
- **STRIPE_SECRET_KEY** - Stripe API key
- **REDIS_URL** - Redis connection URL
- **JWT_SECRET** - JWT signing secret

## Deployment

### To Railway/Vercel

```bash
# Build
npm run build

# Deploy
# Follow platform-specific instructions
```

### To AWS

```bash
# Build Docker images
docker build -t shieldship-backend ./packages/backend
docker build -t shieldship-frontend ./packages/frontend

# Push to ECR and deploy to ECS/EKS
```

## Contributing

1. Create feature branch: `git checkout -b feature/xyz`
2. Make changes and commit: `git commit -m "Add feature"`
3. Push: `git push origin feature/xyz`
4. Open Pull Request

## License

MIT
