# Billing Worker

Background worker that processes subscription billing cycles, handles retries with exponential backoff, and manages subscription lifecycle state transitions.

## Architecture

```
BillingScheduler (scheduler.ts)
  └── BillingService (billing.ts)
        ├── findDueCycles()        — query due cycles from DB
        ├── findRetryableCycles()  — query failed cycles ready for retry
        ├── processCycle(cycleId)  — idempotent billing attempt
        ├── processGracePeriods()  — ACTIVE → GRACE_PERIOD
        └── processFailedSubscriptions() — GRACE_PERIOD → FAILED
```

## Core Concepts

### Billing Cycles

A `BillingCycle` represents a single billing event for a subscription agreement. Each cycle has:
- `scheduledAt` — when billing should be attempted
- `isClosed` — whether the cycle has been settled or abandoned
- `attemptCount` — number of attempts made
- `billedAmountSpl` — amount actually charged on success

Cycles are created when a subscription is first established and then on a recurring basis according to the plan's `billingPeriodDays`.

### Idempotency & Double-Charge Prevention

Each billing attempt uses a **deterministic idempotency key**:

```
bill_${cycleId}_attempt${N}
```

**Workflow:**
1. Before ANY ledger submission, a `BillingAttempt` record is created in DB with status `PENDING`
2. Check if an attempt with the same `idempotencyKey` already exists with status `SETTLED` or `SUBMITTED`
3. If a successful attempt exists → skip (return `SKIPPED`)
4. Only then submit the `BillBaseFee` command to the ledger
5. If submission fails before confirmation → the `BillingAttempt` is left with status `FAILED` and a retry can be scheduled

This prevents double-charging even if the worker crashes between ledger submission and DB update.

### Ledger Command Flow

The worker exercises `CommercialAgreement_BillBaseFee` on the ledger:

```typescript
buildBillBaseFeeCommand(agreementContractId, {
  invoiceId: idempotencyKey,
  feeAmountSPL: feeAmount.toFixed(8),
});
```

The idempotency key is passed as `invoiceId` to the ledger, providing a second layer of deduplication at the ledger level.

## Retry Policy

### Retry Schedule

Exponential backoff with no immediate retry:

| Attempt | Delay after previous failure |
|---------|------------------------------|
| 1 (initial) | — (runs immediately when due) |
| 2 | 1 minute |
| 3 | 5 minutes |
| 4 | 30 minutes |

After attempt 4 fails, the subscription transitions to `FAILED` status.

### Retry Eligibility

A failed cycle is eligible for retry when:
1. It has a failed/insufficient-balance attempt
2. The retry delay for that attempt number has elapsed
3. `agreement.status` is still `ACTIVE`
4. `cycle.isClosed` is still `false`

### Classifying Failures

| Error type | Retryable? | Reason |
|------------|------------|--------|
| Ledger returns `INSUFFICIENT_BALANCE` | Yes | Subscriber can top up |
| Ledger submission times out | No | Ambiguous — marked `SUBMITTED`, retry after explicit timeout |
| Ledger returns unclassified error | No | Marked `FAILED`, no auto-retry |
| Transient errors (`TIMEOUT`, `CONNECTION_REFUSED`, `DEADLINE_EXCEEDED`, `RESOURCE_EXHAUSTED`) | Yes | Network/ledger hiccups |

## Subscription Lifecycle State Machine

```
ACTIVE
  │  (nextBillingAt < now)
  ▼
GRACE_PERIOD
  │  (max retries exceeded)
  ▼
FAILED
```

**Transition triggers:**
- `ACTIVE → GRACE_PERIOD`: `nextBillingAt` is in the past when the billing cycle runs
- `GRACE_PERIOD → FAILED`: All retry attempts exhausted (attemptNumber >= plan.maxRetryAttempts)

## Low Balance Detection

Each billing cycle checks `balanceSpl < monthlyFeeSpl`:
- If true: creates a `TopupAlert` record for merchant notification
- Marks the attempt as `INSUFFICIENT_BALANCE`
- Billing continues to retry per the retry schedule

## Modes

### Dry-Run Mode (default)

`BILLING_MODE=dry-run` — no ledger submission. Billing attempts are simulated:
- `BillingAttempt` records are created with status `SETTLED` immediately
- No actual SPL tokens are moved
- Useful for development and testing

### Live-Run Mode

`BILLING_MODE=live-run` — submits `BillBaseFee` commands to the Canton ledger via `go-wallet-daml`.

## CLI Commands

```bash
# Run one-shot billing cycle (grace periods + due + retryable + failed transitions)
pnpm dev process due now

# Retry failed cycles only
pnpm dev retry failed now

# Check low-balance subscriptions (emit alerts)
pnpm dev recalc deposits now
```

## Health Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Service health, scheduler status |
| `GET /ready` | Readiness probe (always 200 in this version) |
| `PUT /mode` | Switch between `dry-run` and `live-run` |

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `BILLING_MODE` | `dry-run` | `dry-run` or `live-run` |
| `BILLING_INTERVAL_MS` | `60000` | Cycle interval when running as daemon |
| `WORKER_PORT` | `3002` | HTTP health server port |
| `NODE_ENV` | `development` | Logging level (production = info) |

## Scheduled Behavior (Daemon Mode)

Every `BILLING_INTERVAL_MS` milliseconds, the scheduler runs:

1. **Grace period transitions** — move `ACTIVE` agreements with overdue `nextBillingAt` to `GRACE_PERIOD`
2. **Due cycles** — process all cycles where `scheduledAt <= now` and no pending attempts
3. **Retryable cycles** — process failed cycles whose retry delay has elapsed
4. **Failed transitions** — move `GRACE_PERIOD` agreements that exceeded max retries to `FAILED`

## Logging

All billing operations emit structured pino logs with:
- `cycleId`, `attemptId`, `attemptNumber` — correlation
- `feeAmount`, `currentBalance` — financial context
- `idempotencyKey` — deduplication anchor
- `mode` — dry-run vs live-run
- `status` — outcome classification

## Webhook Events

The API service dispatches webhooks to merchants on billing events. See `apps/api/src/services/webhook.ts` for the event dispatch logic.

##尚未

- [ ] `go-wallet-daml` integration — `submitLedgerCommand` is a placeholder in `BillingService.processCycle`
- [ ] Actual ledger confirmation polling — `SUBMITTED` status currently means "submission succeeded but we don't know final state", needs a confirmation loop
- [ ] `CommercialAgreementSettlement` choice — the settlement step after invoice creation is stubbed
- [ ] Metrics (Prometheus) — structured metrics for billing outcomes, latencies, retry rates
