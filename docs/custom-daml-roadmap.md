# Canton Subscription Protocol — Custom Daml Lab
## MVP vs Future Protocol Design

---

## What Was Built (MVP)

The MVP (`apps/worker`, `apps/api`, `apps/web`) implements a **wallet-critical path** using Canton Ledger's pre-built **Utility Commercial Agreement** DAR. The billing flow runs through `CommercialAgreement_BillBaseFee`, which is exercised by a billing worker. This approach:

- Uses Canton-provided DA Commercial Agreement templates
- Requires Loop Wallet for subscriber onboarding (`CommercialAgreementOffer_AcceptAndTopup`)
- Runs a separate billing worker process that exercises ledger choices on schedule
- Works today — it's the live demo path

```
Subscriber → Loop Wallet → AcceptAndTopup → CommercialAgreement → BillBaseFee (worker)
```

---

## What This Lab Explores (Future Protocol)

The lab (`daml-lab/`) explores a **fully custom subscription protocol** defined in Daml, where the protocol logic itself is modeled as Daml templates rather than relying on a pre-built commercial agreement DAR.

This is not on the current critical path — it's a **design exploration** for what a bespoke subscription protocol could look like if we defined it from scratch in Daml.

### Key differences

| Aspect | MVP (Wallet Path) | Lab (Custom Protocol) |
|---|---|---|
| Template source | `DA Commercial Agreement` DAR | Custom `Subscription.daml` |
| Billing trigger | Worker exercises `BillBaseFee` | Custom `BillSubscriber` choice |
| Retry logic | Config maps + worker loop | `RetryState` contract on ledger |
| Subscriber model | Loop Wallet party + agreement | `Subscriber` template with deposit account |
| Merchant model | Merchant party + agreement | `Merchant` template with plan registry |
| Pause/Resume | Not in MVP | Custom `PauseAgreement` / `ResumeAgreement` choices |
| Cancel | Not in MVP | Custom `CancelAgreement` choice with teardown |
| Authority pattern | Single agreement owner | Merchant/Subscriber co-authority |
| Testing | Vitest + Playwright | Daml Script |

### When this would matter

- If you need subscription semantics that don't fit `CommercialAgreement_BillBaseFee`
- If you want the ledger itself to track retry state (not just the worker DB)
- If you want subscribers to control pause/resume on-ledger without merchant intervention
- If you want a multi-step agreement with custom lifecycle choices

### How to run the lab

```bash
cd daml-lab/subscription-protocol
daml build
cd ../subscription-protocol-tests
daml build
daml script --dar .dar --ledger-host localhost --port 6865
```

---