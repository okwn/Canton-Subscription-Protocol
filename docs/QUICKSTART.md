# Quick Start

## Prerequisites

- Node.js 22+
- pnpm 9+
- Docker & Docker Compose
- PostgreSQL 16 (or use Docker)

## 1. Clone & Install

```bash
git clone <repo>
cd Canton_Subscription_Protocol
pnpm install
```

## 2. Start Infrastructure

```bash
docker compose -f infra/docker-compose.dev.yml up -d
```

Verifies:
```bash
docker compose -f infra/docker-compose.dev.yml ps
# All services should show "healthy"
```

## 3. Database Setup

```bash
# Push schema to database
pnpm db:push

# Seed with demo data
pnpm db:seed
```

Expected output:
```
✅ Seed completed successfully!
  - Merchant: mch_merchant_001
  - Plans: 3
  - Checkout Links: 2
  - Subscribers: 3
  - Agreements: 2
```

## 4. Run Services

**Option A — All services (recommended for demo):**
```bash
pnpm dev
```

**Option B — Individual services:**
```bash
# Terminal 1: API
pnpm --filter @canton/api dev

# Terminal 2: Worker
pnpm --filter @canton/worker dev

# Terminal 3: Web
pnpm --filter @canton/web dev
```

## 5. Verify

| Service | URL | Expected |
|---------|-----|----------|
| Web | http://localhost:3000 | Merchant portal home |
| API | http://localhost:3001/health | `{"status":"ok"}` |
| Worker | http://localhost:3002/health | `{"status":"ok"}` |
| Prisma Studio | `pnpm db:studio` | DB browser |

## Demo Flows

### Merchant Flow
1. Open http://localhost:3000/merchant
2. View dashboard: active subscriptions, MRR, recent billing
3. Create a plan or view existing ones
4. Check subscriber list
5. View billing events

### Subscriber Checkout Flow
1. Open http://localhost:3000/checkout/subscribe-basic
2. View plan details (no wallet needed)
3. Click "Connect Loop Wallet" → simulated wallet with 100 SPL
4. See balance summary, confirm subscription
5. Redirected to status page with subscription state

### Billing Worker
```bash
# Process due cycles once
pnpm --filter @canton/worker dev "process due now"

# Check low balances
pnpm --filter @canton/worker dev "recalc deposits now"
```

## Docker Production

```bash
# Build images
docker build -f Dockerfile.api -t canton-api .
docker build -f Dockerfile.worker -t canton-worker .
docker build -f Dockerfile.web -t canton-web .

# Run with production compose
POSTGRES_PASSWORD=secure_password \
BILLING_MODE=live-run \
docker compose -f infra/docker-compose.prod.yml up -d
```

## Troubleshooting

**DB connection refused**: Ensure Postgres is running and `DATABASE_URL` matches
```bash
docker compose -f infra/docker-compose.dev.yml logs db
```

**Worker not processing**: Check it's in `dry-run` mode (default in dev). Set `BILLING_MODE=live-run` for real ledger calls.

**Explorer returning empty**: This is expected — Lighthouse explorer requires network access and may be rate-limited. UI degrades gracefully.
