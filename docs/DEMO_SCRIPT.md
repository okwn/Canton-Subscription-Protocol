# Demo Script

**Audience**: Hackathon judges. Duration: 5 minutes.

## Setup (before demo)

```bash
docker compose -f infra/docker-compose.dev.yml up -d
pnpm db:push && pnpm db:seed
pnpm dev
```

Open tabs: Merchant Portal (`localhost:3000/merchant`) and Subscriber Checkout (`localhost:3000/checkout/subscribe-basic`).

---

## Demo Steps

### 1. Merchant Portal — Dashboard
**Show**: http://localhost:3000/merchant

- 2 active subscriptions (Alice + Bob)
- Basic Plan at 10 SPL/month, Pro Plan at 25 SPL/month
- MRR shown in SPL

**Talk track**: "Merchants define plans, get a shareable checkout link, and manage subscribers."

### 2. Billing Worker — Idempotency
**Terminal**: `pnpm --filter @canton/worker dev "process due now"`

- Shows billing cycle running with idempotency keys
- Alice's pending cycle processed
- 10 SPL settled in dry-run

**Talk track**: "The worker runs on a schedule. Each attempt uses a deterministic key — `bill_${cycleId}_attemptN}`. If the same key already succeeded, we skip. No double-charging."

### 3. Subscriber Checkout
**Show**: http://localhost:3000/checkout/subscribe-basic

- Step 1: Plan details visible before wallet connect
- Step 2: Connect simulated Loop Wallet (100 SPL)
- Step 3: Deposit selection + subscription confirmation
- Step 4: Processing animation (ledger commands simulated)
- Step 5: Success with subscription ID

**Talk track**: "Subscriber sees plan details first. No wallet required yet. Then they connect — we create their Subscriber record. They pick a deposit, confirm, and are redirected to their status page."

### 4. Subscription Status
**Show**: Subscriber status page after checkout

- State: `active`
- Ledger events listed
- Balance and billing history

**Talk track**: "All states handled: pending, active, low_deposit, payment_failed, grace_period, revoked."

### 5. Billing Detail + Explorer
**Show**: http://localhost:3000/merchant/billing → click a cycle

- Local attempt record + ledger tx hash
- "Verified on ledger" vs "Pending local sync" badges
- Tx hash links to Lighthouse explorer

**Talk track**: "We show exactly which data comes from our DB vs. the read-only explorer. If explorer is unavailable, the UI degrades gracefully."

### 6. Debug Dashboard
**Show**: http://localhost:3000/merchant/debug

- Explorer sync lag indicator
- Billing status counts
- Reconciliation items
- Ledger event timeline + local audit log

**Talk track**: "Full observability. Every billing attempt is traced by request ID, correlation ID, and idempotency key."

---

## Demo Mode Indicator

When `BILLING_MODE=dry-run` (default in dev), a "Demo Mode" badge is shown in the worker health response and in the billing UI. No real SPL tokens are moved in demo mode.

## Simulated vs. Real

| Feature | In Demo | In Production |
|---------|---------|---------------|
| Wallet | Simulated (100 SPL) | Real Loop Wallet |
| Billing | Dry-run (no ledger calls) | Live ledger |
| Idempotency | Full (DB-based) | Full (DB + ledger) |
| Explorer | Real Lighthouse API | Real Lighthouse API |
| Webhooks | Real delivery | Real delivery |
| Retry policy | Full (delayed) | Full (delayed) |
