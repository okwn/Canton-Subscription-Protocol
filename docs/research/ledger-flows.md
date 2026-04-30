# Ledger Akışları — Canton Subscription Protocol

## Özet Akış Diyagramı

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                          HACKATHON DEMO AKTÖRLERİ                             │
│                                                                                │
│   ┌─────────────┐         ┌─────────────────┐         ┌──────────────────┐  │
│   │  OPERATOR   │         │      Canton     │         │    SUBSCRIBER    │  │
│   │  (Backend)  │         │    Ledger       │         │   (Loop Wallet)  │  │
│   └─────────────┘         └─────────────────┘         └──────────────────┘  │
│         │                       │                            │               │
└─────────┼───────────────────────┼────────────────────────────┼───────────────┘
          │                       │                            │
          │  1. Create Offer      │                            │
          │──────────────────────>│                            │
          │                       │                            │
          │  2. [OFFER_CREATED]   │                            │
          │                       │                            │
          │                       │  3. Accept + Topup          │
          │                       │<───────────────────────────│
          │                       │                            │
          │  4. [AGREEMENT_ACTIVE]│                            │
          │                       │                            │
          │  5. BillBaseFee       │                            │
          │──────────────────────>│                            │
          │                       │                            │
          │  6. [INVOICE_CREATED] │                            │
          │                       │                            │
          │  7. Settlement confirm │                            │
          │                       │                            │
          │  [SETTLED]            │                            │
          │                       │                            │
```

---

## Akış 1: Abonelik Onboarding (CommercialAgreementOffer_AcceptAndTopup)

### Adım 1: Operator Offer Oluşturur

**Template**: `CommercialAgreementOffer`
**Tetikleyici**: Operator yeni subscriber için teklif oluşturur
**Parameters**:
- `offerId`: Unique identifier
- `operator`: Operator party
- `subscriber`: Subscriber party (henüz yoksa oluşturulur)
- `terms`: Fee amount, billing period, start date
- `initialDeposit`: İlk yükleme miktarı (SPL)

```daml
// Backend go-wallet-daml ile gönderilen command
Create CommercialAgreementOffer with
  operator = "operator_party"
  subscriber = "subscriber_party"  
  feeAmount = 10.0  -- SPL
  billingPeriodDays = 30
  initialDeposit = 50.0  -- SPL
```

### Adım 2: Subscriber Offer'ı Kabul Eder + İlk Depozito

**Template**: `CommercialAgreementOffer_AcceptAndTopup` (combined choice)
**Tetikleyici**: Subscriber QR ile bağlanır, offer'ı görür, kabul eder
**Parameters**:
- `topupAmount`: İlk yükleme (minimum initialDeposit olmalı)

```daml
// Subscriber'ın kabulü + topup
exerciseBy @CommercialAgreementOffer offerId
  AcceptAndTopup with
    topupAmount = 50.0
```

### Adım 3: Atomic Sonuç

**Oluşan Contract'lar**:
1. `CommercialAgreement` (active)
2. `TopUpState` (operator hesabında, subscriber wallet'ına atanmış)
3. `Holding` (subscriber'ın deposit'i)

**Transaction atomic** — ya tamamı başarılı ya rollback

---

## Akış 2: Periyodik Tahsilat (CommercialAgreement_BillBaseFee)

### Adım 1: Operator Billing Trigger

**Template**: `CommercialAgreement_BillBaseFee`
**Tetikleyici**: Backend cron/job her billing period sonunda çalışır
**Parameters**:
- `agreementId`: Active commercial agreement
- `feeAmount`: Tahsil edilecek miktar

```go
// Backend'de
billRequest := BillBaseFeeRequest{
  AgreementId: agreement.ContractId,
  FeeAmount: 10.0,  // SPL
  InvoiceDate: time.Now(),
}
```

### Adım 2: Invoice Oluşturulur

**Template**: `CommercialAgreementInvoice`
**Oluşturan**: Canton ledger (otomatik)
**State**: PENDING

```daml
// Invoice contract
CommercialAgreementInvoice with
  operator = "operator_party"
  subscriber = "subscriber_party"
  amount = 10.0
  dueDate = calculatedFromBillingPeriod
  status = PENDING
```

### Adım 3: Subscriber Bakiye Kontrolü

**Kontrol**: Subscriber wallet balance >= invoice amount
**Sonuç A**: Yeterli bakiye → otomatik settlement
**Sonuç B**: Yetersiz bakiye → notification, manual topup gerekiyor

### Adım 4: Settlement

**Template**: `CommercialAgreementSettlement`
**Choice**: `Settle` (operator veya subscriber tarafından)

```daml
// Settlement
exerciseBy @CommercialAgreementInvoice invoiceId
  Settle with
    settlementAmount = 10.0
```

### Adım 5: Receipt

**Oluşan**: `CommercialAgreementReceipt`
**Archived**: Invoice contract

---

## Akış 3: Manuel Topup (TopUpState)

### Adım 1: Subscriber Topup İsteği

**Template**: `TopUpState` (mevcut contract)
**Choice**: `RequestTopUp`

```daml
exerciseBy @TopUpState topUpStateId
  RequestTopUp with
    amount = 25.0
```

### Adım 2: Operator Onayı (opsiyonel)

**Choice**: `ApproveTopUp` (operator)
**Not**: MVP'de auto-approve olabilir

### Adım 3: Transfer

**Internal**: Operator hesabından subscriber'a SPL transfer
**Oluşan**: Yeni `Holding` contract

---

## Akış 4: TransferPreapproval (V2 İçin Not)

### Not
Bu akış hackathon'da implemente EDİLMEYECEK ama tasarımda duruyor.

```daml
// Subscriber approves operator to pull funds
Create TransferPreapproval with
  from = subscriber
  to = operator
  maxAmount = 100.0
  expiresAt = someDate

// Operator pulls when billing is due
exerciseBy @TransferPreapproval approvalId
  PullFunds with
    amount = 10.0
```

---

## Demo Senaryosu (Baştan Sona)

### Rol Dağılımı
- **Demo Operator**: Backend service (localhost:8080)
- **Demo Subscriber**: Loop Wallet (QR ile bağlanan kullanıcı)
- **Ledger**: Canton Devnet

### Senaryo Adımları

```
[SETUP - Backend hazırlığı]
1. Backend başlatılır (Go service)
2. Canton Devnet'e go-wallet-daml ile bağlanır
3. Operator party active olur

[STEP 1 - Subscriber Kaydı (0:00)]
4. Kullanıcı Loop Wallet'ı açar
5. Backend QR code üretir (session)
6. Kullanıcı QR'ı tarar, bağlanır
7. Backend'de subscriber party oluşturulur

[STEP 2 - Abonelik Onboarding (0:30)]
8. Backend subscriber için CommercialAgreementOffer oluşturur
9. Frontend'de kullanıcı offer'ı görür (10 SPL/ay, 30 gün)
10. Kullanıcı "Subscribe + 50 SPL Topup" butonuna basar
11. Transaction imzalanır (Loop Wallet)
12. commercial-agreement active olur
13. Kullanıcı bakiyesi: 50 SPL (hesabında)

[STEP 3 - Billing (Demo: 1 dakika sonra - simüle)]
14. Backend cron 1 dakika sonra BillBaseFee çağırır
15. Invoice oluşur (10 SPL)
16. Settlement otomatik yapılır (hesapta yeterli: 50-10=40)
17. Backend console'da: "10 SPL tahsil edildi" log

[STEP 4 - Yetersiz Bakiye Demo (Demo: 5 dakika sonra)]
18. Backend tekrar BillBaseFee çağırır
19. Invoice oluşur
20. Yetersiz bakiye! (40-10=30 SPL kaldı, 10 SPL daha düşülecek)
21. Hata: "Insufficient balance" - settlement başarısız
22. Frontend'de uyarı gösterilir: "Please topup"

[STEP 5 - Manuel Topup (Demo: kullanıcı aksiyonu)]
23. Kullanıcı "Topup 25 SPL" butonuna basar
24. Transaction onaylanır
25. Yeni bakiye: 30+25=55 SPL

[STEP 6 - Final Settlement]
26. Backend tekrar BillBaseFee çağırır
27. 10 SPL tahsil edilir
28. Final bakiye: 55-10=45 SPL
29. Receipt oluşur
```

---

## State Diagramı

```
                    OFFER_PENDING
                         │
                         │ [Subscriber accepts + topup]
                         ▼
                 ┌───────────────┐
                 │  AGREEMENT_    │
                 │   ACTIVE      │
                 └───────┬───────┘
                         │
          ┌──────────────┼──────────────┐
          │              │              │
          ▼              ▼              ▼
   ┌───────────┐  ┌───────────┐  ┌───────────┐
   │ INVOICE_  │  │ INVOICE_  │  │ INVOICE_  │
   │ PENDING   │  │ SETTLED   │  │ FAILED    │
   └─────┬─────┘  └───────────┘  └─────┬─────┘
         │                              │
         │ [Auto/Manual]                │ [User tops up]
         ▼                              ▼
   ┌───────────┐                  ┌───────────┐
   │ RECEIPT   │                  │  BACK TO  │
   │ CREATED   │                  │  ACTIVE   │
   └───────────┘                  └───────────┘
```

---

## Contract Template Listesi

| Template | Tür | Açıklama |
|---------|-----|----------|
| `CommercialAgreementOffer` | Utility | Abonelik teklifi |
| `CommercialAgreementOffer_AcceptAndTopup` | Utility | Kabul + ilk yükleme |
| `CommercialAgreement` | Utility | Aktif abonelik sözleşmesi |
| `CommercialAgreementInvoice` | Utility | Fatura |
| `CommercialAgreementSettlement` | Utility | Ödeme settlement'ı |
| `CommercialAgreementReceipt` | Utility | Ödeme makbuzu |
| `TopUpState` | Splice.Wallet | Kullanıcı topup durumu |
| `TransferPreapproval` | Splice.Wallet | Otomatik çekme yetkisi |
| `Holding` | Splice.Wallet | SPL token varlığı |
