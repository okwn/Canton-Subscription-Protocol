# Canton Subscription Protocol — SPEC.md

## 1. Overview

**Project Name**: Canton Subscription Protocol
**Type**: Hackathon MVP
**Core Functionality**: Periodic cryptocurrency subscription collection via Commercial Agreements on Canton Ledger
**Target Users**: Operators (merchants) collecting fees from Subscribers (users) using Loop Wallet

## 2. Architecture

### Tech Stack
- **Ledger**: Canton Network (Devnet)
- **Backend**: Go + go-wallet-daml + Loop SDK client
- **Frontend**: Next.js + Loop SDK (TypeScript)
- **DAR Files**: Splice built-in + Utility Commercial Agreement

### Key Design Decisions
- Backend mediates ALL ledger interactions (no direct frontend→ledger)
- CommercialAgreementOffer_AcceptAndTopup for onboarding
- CommercialAgreement_BillBaseFee for periodic collection
- Auto Topup: designed but NOT implemented in MVP

## 3. Folder Structure

```
src/
├── backend/               # Go service
│   ├── cmd/server/       # Entry point
│   └── internal/
│       ├── api/          # REST handlers
│       ├── canton/       # gRPC client
│       ├── loopsdk/      # Loop SDK client
│       ├── subscription/ # Business logic
│       └── models/       # Types
├── frontend/             # Next.js
│   └── src/
│       ├── app/          # Pages
│       ├── components/   # UI components
│       ├── hooks/        # Custom hooks
│       └── lib/          # API client
└── contracts/            # DAML reference (DAR info)
```

## 4. MVP Scope

### IN SCOPE
- CommercialAgreementOffer creation (operator)
- AcceptAndTopup flow (subscriber)
- BillBaseFee periodic billing (operator)
- Invoice/Settlement/Receipt
- Loop SDK wallet connection
- go-wallet-daml Canton client
- Basic REST API
- React frontend with wallet connect

### OUT OF SCCOPE (knowingly)
- Auto Topup (designed but not coded)
- TransferPreapproval automation
- Mainnet deployment
- Multi-currency
- KYC/AML
- Security audit
- Multi-operator support

## 5. Demo Flow

1. Operator creates CommercialAgreementOffer
2. Subscriber connects via Loop Wallet (QR)
3. Subscriber accepts offer + deposits 50 SPL
4. CommercialAgreement becomes active
5. Operator bills 10 SPL (simulated monthly)
6. Settlement → 40 SPL remaining
7. (Demo) Insufficient balance scenario
8. Manual topup
9. Successful final billing

## 6. Success Criteria

- [ ] Full onboarding in < 2 minutes
- [ ] TX confirmation < 5 seconds
- [ ] 100% billing accuracy
- [ ] All error states handled
- [ ] Working demo flow end-to-end
