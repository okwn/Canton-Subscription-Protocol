# Canton Subscription Protocol

**Periodic cryptocurrency subscription collection on Canton Ledger.**

## What it does

Merchants define subscription plans with SPL fees. Subscribers connect via Loop Wallet, deposit SPL tokens, and are billed automatically each billing period. All ledger interactions use Canton Commercial Agreements.

## Quick Start

```bash
# 1. Install
pnpm install

# 2. Start infrastructure
docker compose -f infra/docker-compose.dev.yml up -d

# 3. Setup database
pnpm db:push && pnpm db:seed

# 4. Run all services
pnpm dev
```

Services: Web `http://localhost:3000` | API `http://localhost:3001` | Worker `http://localhost:3002`

## Demo Mode

Runs without real ledger credentials. All billing is simulated. No SPL tokens moved.

```bash
BILLING_MODE=dry-run pnpm --filter @canton/worker dev
```

## Key Features

- **Merchant Portal**: Plans, checkout links, subscriber management, billing history
- **Checkout Flow**: Public subscription page with Loop Wallet integration
- **Billing Worker**: Idempotent billing with exponential backoff retry
- **Ledger Explorer**: Read-only event verification via Lighthouse API
- **Webhook Events**: Merchant callbacks for billing and subscription events
- **Debug Dashboard**: Sync lag, reconciliation, and delivery logs

## Docs

- [QUICKSTART.md](docs/QUICKSTART.md) — Step-by-step setup
- [ENVIRONMENT.md](docs/ENVIRONMENT.md) — Environment variables
- [DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) — Demo walkthrough
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design
- [docs/billing-worker.md](docs/billing-worker.md) — Billing worker internals
- [docs/api](docs/api/) — API routes reference
