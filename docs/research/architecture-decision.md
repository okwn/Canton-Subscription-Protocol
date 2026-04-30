# Mimari Kararlar — Canton Subscription Protocol

## ADR-001: MVP Akış Seçimi

### Karar
Commercial Agreement tabanlı abonelik akışı kullanılacak.

### Gerekçe
- Canton Utilities `Commercial Agreement` DAR'ı hazır ve test edilmiş
- `CommercialAgreementOffer_AcceptAndTopup` — ilk onay + deposit tek atomic transaction'da
- `CommercialAgreement_BillBaseFee` — operator tarafından periyodik tahsilat
- Utility Commercial Agreement SPLICE token ile ücretlendirme yapıyor (gas gerekmiyor)

### Seçilen Akışlar

```
Akış 1: Onboarding (CommercialAgreementOffer_AcceptAndTopup)
─────────────────────────────────────────────────────────────
Operator                    Canton                         Subscriber
   │                            │                               │
   │──Create Offer─────────────>│                               │
   │                            │                               │
   │                     Offer Created                           │
   │                            │                               │
   │                            │<──Accept + Initial Topup───────│
   │                            │                               │
   │                     Agreement Active                       │
   │                            │                               │
   │<──Acknowledgement──────────│                               │


Akış 2: Periyodik Tahsilat (CommercialAgreement_BillBaseFee)
─────────────────────────────────────────────────────────────
Operator                    Canton                         Subscriber
   │                            │                               │
   │──BillBaseFee──────────────>│                               │
   │                            │                               │
   │                     Invoice Created                        │
   │                            │                               │
   │                     [Auto-?] Debit Request                │
   │                            │                               │
   │<──Settlement Confirmation──│                               │
   │                            │                               │
```

### Alternatifler Ret

| Alternatif | Ret Nedeni |
|------------|------------|
| Direct TransferPreapproval | Tek seferlik, subscription için uygun değil |
| Her tx için ayrı onay | Kullanıcı deneyimi kötü, hackerathon demo için yavaş |
| Custom subscription DAR | Zaman alır, Utilities ile çakışır |
| DAR-kullanmayan native transfer | Gas, wallet balance yönetimi karmaşıklığı |

---

## ADR-002: Wallet Entegrasyon Stratejisi

### Karar
**Third-party wallet kullanılmayacak — Loop SDK + go-wallet-daml ile backend mediate edecek**

### Gerekçe
- Hackathon süresi kısıtlı — güvenlik audit, key management için zaman yok
- Loop SDK hackathon sponsoru ve hazır
- go-wallet-daml Canton'a direct gRPC erişimi sağlıyor
- Frontend ledger'a DIRECT BAĞLANMAYACAK — backend her zaman aracı

### Mimari Pozisyon

```
┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React/Next)                        │
│                   Loop SDK — Wallet Connection                        │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ QR / Transaction Signing
┌──────────────────────────────────▼──────────────────────────────────┐
│                         BACKEND (Go)                                  │
│  ┌─────────────────┐    ┌──────────────────┐    ┌────────────────┐  │
│  │   Loop SDK      │    │  go-wallet-daml  │    │  Subscription  │  │
│  │  (dApp Client)  │    │  (Canton gRPC)   │    │    Service     │  │
│  └─────────────────┘    └──────────────────┘    └────────────────┘  │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │ gRPC
┌──────────────────────────────────▼──────────────────────────────────┐
│                    CANTON LEDGER (Devnet)                            │
│  ┌─────────────────┐    ┌──────────────────┐    ┌────────────────┐  │
│  │  Splice.Wallet  │    │ Commercial Agree │    │  Token Standard │  │
│  │    (DAR)        │    │    (DAR)         │    │    (DAR)        │  │
│  └─────────────────┘    └──────────────────┘    └────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

### Ret Edilen Alternatifler

| Alternatif | Ret Nedeni |
|------------|------------|
| Frontend direkt ledger erişimi | Private key güvenliği, security audit gerekli |
| Darqave/LedgerWallet | Hackathon scope dışı |
| Custom wallet implementation | Zaman alır |

---

## ADR-003: Operator = Merchant Modeli

### Karar
**Merchant rolü `operator` olarak modellenecek — ayrı subscriber/operator yok**

### Gerekçe
- MVP'de tek operator olacak
- Commercial Agreement'ın `operator` tarafı deployer'ın Canton identity'si
- Subscriber = end user (Loop wallet holder)

### Model

```
operator (deployer) ──owns──> CommercialAgreement
subscriber (user)    ──owns──> Wallet + Agreement acceptance
```

---

## ADR-004: Auto Topup Stratejisi

### Karar
**Auto Topup tasarımda hesaba katılacak ama MVP'de implement EDİLMEYECEK**

### Tasarım Notu
```
TopUpState contract'ı Utilities'de mevcut:
- Threshold (minimum balance)
- TopUpAmount (ne kadar eklenecek)
- AutoTopupEnabled flag

MVP'de: Manuel topup + yetersiz bakiye uyarısı
V2'de: Auto topup enable flag + threshold trigger
```

---

## ADR-005: TransferPreapproval Desteği

### Karar
**Scope dışı ama akışı desteklemek için backend hazırlığı yapılacak**

### Not
- Loop Wallet zaten TransferPreapproval içeriyor
- MVP sonrası: recurring payment için `TransferPreapproval` ile otomatik tahsilat
- Backend'de `pending_transfers` tablosu tutulabilir

---

## ADR-006: DAR Seçimi

### Karar
Splice built-in + Utilities Commercial Agreement kullanılacak.

### Kullanılacak DAR'lar

| DAR | Versiyon | Kullanım |
|-----|----------|----------|
| splice-amulet | (built-in) | Token standard, SPLICE coin |
| splice-wallet | (built-in) | TopUpState, TransferOffer, TransferPreapproval |
| utility-commercial | (Utilities Devnet) | CommercialAgreement, BillBaseFee |
| utility-collateral | (Utilities Devnet) | Gerekirse margin/guarantee |

---

## ADR-007: Scope Dışı Bırakılanlar (Bilerek)

| Karar | Gerekçe |
|-------|---------|
| Mainnet deployment | Devnet yeterli hackathon için |
| Multi-currency support | Tek currency (SPLICE/SPL) yeterli |
| Dispute resolution | MVP'de basit settlement yeterli |
| KYC/AML integration | Hackathon scope dışı |
| Real payment gateway | Simüle edilmiş tahsilat yeterli |
| Auto topup implementation | Tasarımda var, kod yok |
| TransferPreapproval otomasyonu | Manuel onay MVP'de yeterli |
| Mobile wallet customization | Loop Wallet kullanılacak |
| Performance optimization | Hackathon demo için baseline yeterli |
| Security audit | Zaman ve kaynak kısıtlı |
