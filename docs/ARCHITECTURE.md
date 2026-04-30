# Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     Canton Ledger                            │
│   (CommercialAgreement, Invoice, Settlement contracts)        │
└──────────────────┬──────────────────────────────────────────┘
                   │ gRPC / Lighthouse API
        ┌──────────┴──────────┐
        ▼                    ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Explorer   │     │  Worker      │     │    API       │
│  (Lighthouse)│     │  Billing     │     │  Fastify     │
│  Read-only  │     │  Scheduler   │     │  REST API    │
└──────────────┘     └──────────────┘     └──────┬───────┘
                                                │
                              ┌─────────────────┼─────────────────┐
                              ▼                                   ▼
                       ┌──────────────┐              ┌──────────────┐
                       │  Merchant    │              │  Subscriber  │
                       │  Portal      │              │  Checkout   │
                       │  (Next.js)   │              │  (Next.js)   │
                       └──────────────┘              └──────────────┘
```

## Data Flow

### Subscription Creation
1. Subscriber visits `/checkout/:slug`
2. API creates `CheckoutLink` + `Subscriber` + `SubscriptionAgreement` (PENDING)
3. API exercises `CommercialAgreementOffer_AcceptAndTopup` on ledger (real or simulated)
4. Webhook fires to merchant

### Billing Cycle
1. Worker queries `BillingCycle` where `scheduledAt <= now` and `isClosed = false`
2. Creates `BillingAttempt` record first (idempotency key = `bill_${cycleId}_attempt${N}`)
3. Exercises `CommercialAgreement_BillBaseFee` on ledger
4. On success: updates agreement balance, closes cycle
5. On insufficient balance: creates `TopupAlert`, schedules retry

## Idempotency

Billing uses two-layer idempotency:
- **DB layer**: `BillingAttempt.idempotencyKey = bill_${cycleId}_attempt${N}` — checked before any ledger call
- **Ledger layer**: `invoiceId` argument passed to `BillBaseFee` choice matches idempotency key

## Explorer Integration

The explorer client (`packages/ledger/src/explorer/explorer-client.ts`) is **read-only**. It queries Lighthouse API for transaction and contract data. All write operations go through the Canton ledger gRPC API.

**Graceful degradation**: if explorer is unavailable, functions return `[]` / `null` — no errors thrown.

## Packages

| Package | Purpose |
|---------|---------|
| `packages/shared` | Shared constants, env schema |
| `packages/ui` | Reusable UI components |
| `packages/db` | Prisma schema + client |
| `packages/ledger` | Ledger adapters, command builders, explorer client |
| `apps/api` | Fastify REST API |
| `apps/web` | Next.js merchant portal + checkout |
| `apps/worker` | Billing scheduler + CLI |

## Data Sources

| Source | Used For |
|--------|---------|
| `local_db` | All write operations, billing attempts, subscriber records, audit logs |
| `explorer (read-only)` | Transaction hashes, contract IDs, event timestamps, sync lag |

Each API response includes a `source` field indicating data provenance. The UI clearly distinguishes `verified on ledger` from `pending local sync` states.
