# Ledger Integration — Canton Subscription Protocol

## Architecture Overview

```
┌─────────────────┐     ┌─────────────────┐     ┌──────────────────┐
│   apps/api      │────▶│  packages/ledger │────▶│  Canton Ledger    │
│                 │     │                 │     │                  │
│  Fastify REST   │     │  Loop Browser    │     │  Devnet/Testnet  │
│  + Prisma       │     │  Utility Comm.   │     │                  │
│  (write model) │     │  Explorer        │     │  Splice.Wallet   │
└─────────────────┘     └─────────────────┘     └──────────────────┘
         │                       │                       ▲
         │                       │                       │
         ▼                       ▼                       │
┌─────────────────┐     ┌─────────────────┐              │
│   apps/worker   │────▶│  Loop Browser   │──────────────┘
│                 │     │  (signing)      │
│  Billing cron   │     └─────────────────┘
└─────────────────┘

packages/ledger/src/
├── loop/             — Loop SDK browser adapter
├── commercial/        — Utility Commercial command builders
├── explorer/          — Lighthouse read-only client
├── errors/           — Ledger error taxonomy
├── config/           — Env config, types, mappers
└── service-interfaces.ts — ILedgerService, ICommercialAgreementService
```

## Supported Templates

### Utility Commercial Agreement (`UtilityCommercial` DAR)
| Template | Choice | Use |
|----------|--------|-----|
| `CommercialAgreementOffer` | Create | Operator creates offer |
| `CommercialAgreementOffer_AcceptAndTopup` | AcceptAndTopup | Subscriber accepts + deposits |
| `CommercialAgreement` | — | Active agreement (read) |
| `CommercialAgreement_BillBaseFee` | BillBaseFee | Operator bills subscriber |
| `CommercialAgreementInvoice` | Settle | Subscriber settles invoice |
| `CommercialAgreement_Revoke` | Revoke | Cancel agreement |

### Splice Wallet (`SpliceWallet` DAR — V2)
| Template | Choice | Use |
|----------|--------|-----|
| `TransferPreapproval` | Create, PullFunds | Auto-pull for billing |
| `TopUpState` | RequestTopup, Approve | Auto topup |

---

## Flow 1: Merchant Creates Subscription Offer

```
Merchant (Backend)                    Canton                         Subscriber
      │                                  │                               │
      │  1. validateSession()            │                               │
      │─────────────────────────────────▶│                               │
      │                                  │                               │
      │  2. buildCreateOfferCommand()     │                               │
      │     (feeAmount, billingPeriod,   │                               │
      │      initialDeposit)              │                               │
      │                                  │                               │
      │  3. submitCommand()              │                               │
      │─────────────────────────────────▶│                               │
      │                                  │  [OFFER_CREATED event]         │
      │                                  │                               │
      │  4. { txHash, status }          │                               │
      │◀─────────────────────────────────│                               │
      │                                  │                               │
      │  5. Store: offerContractId,       │                               │
      │     ledgerOfferContractId,         │                               │
      │     idempotencyKey in DB          │                               │
      │                                  │                               │
```

**DB Records Created:**
- `SubscriptionAgreement` (status: PENDING, ledgerOfferContractId set)
- `AuditLog` (action: SUBSCRIPTION_CREATED)

**Idempotency:** `create_offer_{offerId}` — duplicate submissions rejected by ledger.

---

## Flow 2: Subscriber Accepts and Tops Up

```
Subscriber (Browser)           Loop SDK              Backend              Canton
        │                          │                    │                    │
        │  1. connectWallet()      │                    │                    │
        │─────────────────────────▶│                    │                    │
        │                          │                    │                    │
        │  2. getActiveContracts(  │                    │                    │
        │     "CommercialAgreementOffer")                │                    │
        │◀────────────────────────│                    │                    │
        │                          │                    │                    │
        │  3. Frontend displays    │                    │                    │
        │     offer + topup form   │                    │                    │
        │                          │                    │                    │
        │  4. acceptOfferWithTopup │                    │                    │
        │     { topupAmountSPL }   │                    │                    │
        │─────────────────────────▶│                    │                    │
        │                          │  5. validateSession │                    │
        │                          │───────────────────▶│                    │
        │                          │                    │                    │
        │                          │  6. buildAcceptAndTopupCommand()        │
        │                          │     (offerContractId, topupAmount)       │
        │                          │                    │                    │
        │                          │  7. submitCommand() │                    │
        │                          │───────────────────────────────────────▶│
        │                          │                    │                    │
        │                          │                    │  [ATOMIC TX]       │
        │                          │                    │  - Offer archived   │
        │                          │                    │  - Agreement created│
        │                          │                    │  - Topup holding    │
        │                          │                    │                    │
        │  8. { txHash, status }  │                    │                    │
        │◀─────────────────────────│                    │                    │
        │                          │                    │                    │
        │  9. Frontend shows       │                    │                    │
        │     success + balance   │                    │                    │
        │                          │                    │                    │
```

**Atomic Guarantee:** `AcceptAndTopup` choice exercises offer archival + agreement creation + topup in single transaction. Either all succeed or all fail.

**DB Records Updated:**
- `SubscriptionAgreement` (status: ACTIVE, ledgerContractId set, balanceSpl updated)
- `SubscriberWallet` (balance increased)

---

## Flow 3: Worker Bills Due Subscription

```
Worker                          Ledger Adapter            Canton              Subscriber Wallet
  │                                    │                     │                        │
  │  1. getActiveAgreements()         │                     │                        │
  │───────────────────────────────────▶│                     │                        │
  │                                    │                     │                        │
  │  2. For each ACTIVE agreement:    │                     │                        │
  │                                    │  3. checkBalance(party)                   │
  │                                    │─────────────────────────────────────────▶│
  │                                    │                     │     { balanceSPL }     │
  │                                    │◀─────────────────────────────────────────│
  │                                    │                     │                        │
  │  [balance >= fee]                 │                     │                        │
  │                                    │  4. buildBillBaseFeeCommand()             │
  │                                    │     (agreementContractId, feeAmount)       │
  │                                    │                     │                        │
  │                                    │  5. submitCommand() │                        │
  │                                    │─────────────────────────────────────────▶│
  │                                    │                     │                        │
  │                                    │                     │  [INVOICE_CREATED]       │
  │                                    │                     │                        │
  │                                    │  6. { invoiceId }  │                        │
  │                                    │◀─────────────────────────────────────────│
  │                                    │                     │                        │
  │                                    │  7. settleInvoice() │                        │
  │                                    │─────────────────────────────────────────▶│
  │                                    │                     │                        │
  │                                    │                     │  [SETTLED]              │
  │                                    │                     │  - Invoice archived     │
  │                                    │                     │  - Settlement created   │
  │                                    │                     │                        │
  │  8. Update DB: billing_cycle,     │                     │                        │
  │     billing_attempt                │                     │                        │
  │                                    │                     │                        │
  │  [balance < fee]                  │                     │                        │
  │  → Create TopupAlert in DB        │                     │                        │
  │  → Do NOT create invoice          │                     │                        │
```

**Pre-flight Check:** Always check balance before billing. If insufficient:
1. Do NOT submit `BillBaseFee` (would create failed invoice)
2. Create `TopupAlert` record
3. Optionally trigger notification

**Retry Logic:** If `BillBaseFee` submission times out:
1. Query invoice status via `getPendingInvoices()`
2. If invoice exists and is PENDING, skip retry
3. If invoice not found, retry with same idempotency key

---

## Error Taxonomy

| Error Code | Type | Action |
|------------|------|--------|
| `WALLET_NOT_CONNECTED` | WalletError | Show connect UI |
| `WALLET_CONNECTION_REJECTED` | WalletError | Retry connect |
| `INSUFFICIENT_HOLDINGS` | PaymentError | Show topup UI |
| `LEDGER_TIMEOUT` | LedgerTimeout | Retry with backoff |
| `DUPLICATE_COMMAND` | Idempotency | Use cached result |
| `UNSUPPORTED_TEMPLATE` | ValidationError | Log + alert |
| `MISSING_EXPLICIT_DISCLOSURE` | DisclosureError | Re-disclose party |

---

## Environment Variables for Production

### Required

| Variable | Description | Example |
|----------|-------------|---------|
| `LEDGER_NETWORK` | Network name | `MAINNET`, `TESTNET`, `DEVNET` |
| `CANTON_GRPC_ADDRESS` | Ledger gRPC endpoint | `mainnet.cantonnetwork.io:6865` |
| `CANTON_LEDGER_ID` | Ledger instance ID | `canton-ledger` |
| `OPERATOR_PARTY` | Merchant's Canton party | `operator@party` |
| `DSO_PARTY_ID` | DSO party for Utility Comm. | `dso@party` |
| `UTILITY_OPERATOR_BACKEND_URL` | Loop SDK backend | `https://api.cantonloop.com` |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `LEDGER_TIMEOUT_SUBMISSION_MS` | 10000 | Command submission timeout |
| `LEDGER_TIMEOUT_CONFIRMATION_MS` | 30000 | TX confirmation timeout |
| `LEDGER_RETRY_MAX_ATTEMPTS` | 3 | Max retry attempts |
| `LIGHTHOUSE_API_URL` | `https://lighthouse.cantonloop.com` | Explorer API |
