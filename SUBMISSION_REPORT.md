# Final Submission Report — Canton Subscription Protocol

## What Was Built

A full-stack MVP demonstrating **recurring SPL payments via Canton Commercial Agreements**.

---

## Project Structure

```
apps/
  api/          Fastify REST API (billing, checkout, explorer proxy, webhooks, debug)
  web/          Next.js 15 subscriber+merchant frontend
  worker/       Billing scheduler with idempotency, exponential backoff, grace periods

packages/
  db/           Prisma schema + migrations
  ledger/       Loop SDK + Canton ledger client + Lighthouse explorer client
  ui/           Shared Button, Card components

daml-lab/       (Future lab — not on critical path)
  subscription-protocol/         Custom Daml templates
  subscription-protocol-tests/   Daml Script tests

docs/           QUICKSTART, ENVIRONMENT, DEMO_SCRIPT, ARCHITECTURE, custom-daml-roadmap

infra/
  docker-compose.dev.yml   Local dev: Postgres + API + Worker + Web
  docker-compose.prod.yml  Production-ready compose with env var substitution

e2e/            Playwright checkout flow tests
```

---

## Critical Path Features

### Subscriber Checkout (`/checkout/[slug]`)
- 6-step flow: Plan → Wallet Connect → Summary → Processing → Success/Error
- `CommercialAgreementOffer_AcceptAndTopup` ledger transaction
- Retry-friendly — status polling with request ID correlation

### Billing Worker (`apps/worker`)
- `BillingScheduler` orchestrates: grace period → due → retryable → failed
- Deterministic idempotency key `bill_${cycleId}_attempt${N}`
- Exponential backoff: 0 → 1 min → 5 min → 30 min (max 4 attempts)
- Double-charge prevention at both worker and ledger layer
- `CommercialAgreement_BillBaseFee` choice exercise
- Grace period transitions: ACTIVE → GRACE_PERIOD (3 days) → FAILED
- Low deposit alert generation (≤ 2× monthly amount)
- Dry-run / live-run modes via CLI
- Health server on port 3002: `/health`, `/ready`, `/mode`

### Ledger Integration
- `CommercialAgreementOffer_AcceptAndTopup` for subscriber onboarding
- `CommercialAgreement_BillBaseFee` for recurring billing
- Loop Wallet SDK with signing, command submission, confirmation polling
- Read-only Lighthouse explorer client with graceful degradation

### Analytics / Debug Layer
- `/api/merchant/debug/sync` — explorer sync health
- `/api/merchant/debug/reconcile` — ledger vs DB reconciliation
- `/api/explorer/contracts`, `/api/explorer/tx/:hash`, `/api/explorer/events/:party` — read-only explorer proxy
- `/merchant/billing/[cycleId]` — billing cycle detail with ledger tx links
- `/merchant/debug` — sync health + event timeline
- `/merchant/webhooks` — webhook delivery log with attempt details

### Observability
- Request IDs (`req_${timestamp}_${random}`) on every API call
- Worker correlation IDs (`wrk_${timestamp}_${random}`) on every billing log
- Structured Pino logging throughout
- `WebhookDelivery` audit log with duration, status code, error message

---

## Test Coverage

| Suite | Tests | Status |
|---|---|---|
| Worker: `billing.test.ts` | RETRY_SCHEDULE (5), isRetryableError (6) | ✅ Pass |
| Worker: `ledger-builders.test.ts` | buildBillBaseFeeCommand (4) | ✅ Pass |
| API: `billing-validation.test.ts` | Zod schemas (8) | ✅ Pass |
| API: `webhook.test.ts` | wallet balance + idempotency regex (6) | ✅ Pass |
| E2E: `checkout.spec.ts` | checkout page, stepper, merchant portal (3) | ⚙️ Configured |

**29 unit tests passing.** Playwright e2e ready to run with `pnpm test:e2e`.

---

## Docker Setup

- `Dockerfile.api` — multi-stage Node 22 Alpine
- `Dockerfile.worker` — multi-stage Node 22 Alpine
- `Dockerfile.web` — multi-stage Node 22 Alpine
- `infra/docker-compose.dev.yml` — 4-service dev stack (Postgres/API/Worker/Web)
- `infra/docker-compose.prod.yml` — production compose with env var substitution

---

## Documentation

| File | Purpose |
|---|---|
| `docs/ARCHITECTURE.md` | System design, data flow, ledger interactions |
| `docs/QUICKSTART.md` | Start the demo in 5 minutes |
| `docs/DEMO_SCRIPT.md` | Step-by-step demo walkthrough |
| `docs/ENVIRONMENT.md` | All env vars with defaults and descriptions |
| `docs/billing-worker.md` | Billing decision logic, state machine |
| `docs/custom-daml-roadmap.md` | MVP vs future Daml lab distinction |

---

## How to Run

```bash
# Start everything
docker compose -f infra/docker-compose.dev.yml up -d

# Or manually
cd apps/api && pnpm dev
cd apps/worker && pnpm dev
cd apps/web && pnpm dev

# Run unit tests
pnpm test

# Run e2e (requires running services)
pnpm test:e2e
```

---

## What's NOT on the Critical Path

- `daml-lab/` — Custom Daml protocol design exploration (future work)
- Explorer integration — graceful degradation, not required for billing
- Daml Script tests — runnable but not connected to the MVP runtime