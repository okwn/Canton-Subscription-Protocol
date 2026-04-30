# Hackathon Scope — Canton Subscription Protocol

## Proje Kimliği

- **Proje Adı**: Canton Subscription Protocol
- **Tip**: Hackathon MVP
- **Hedef**: Çalışan abonelik altyapısı — CC tahsilatı + Loop Wallet entegrasyonu
- **Demo Odak**: Start-to-finish subscription flow görünürlüğü

---

## Kapsam İçi (IN SCOPE)

### 1. Abonelik Onboarding
- [x] CommercialAgreementOffer oluşturma (operator)
- [x] AcceptAndTopup akışı (subscriber)
- [x] Atomic transaction garantisi
- [x] İlk deposit (50 SPL minimum)

### 2. Periyodik Tahsilat
- [x] BillBaseFee çağrısı (operator)
- [x] Invoice oluşumu
- [x] Settlement handling
- [x] Yetersiz bakiye hatası
- [x] Receipt oluşumu

### 3. Wallet Entegrasyonu
- [x] Loop SDK ile frontend ↔ wallet bağlantısı
- [x] QR code tabanlı session
- [x] Transaction imzalama
- [x] go-wallet-daml ile backend ↔ Canton

### 4. Backend Service
- [x] Go tabanlı API server
- [x] Canton gRPC client (go-waml)
- [x] Loop SDK client (dApp tarafı)
- [x] Subscription state management
- [x] Basic REST API (frontend için)

### 5. Frontend
- [x] React/Next.js uygulaması
- [x] Loop SDK entegrasyonu
- [x] Offer görüntüleme
- [x] Topup butonu
- [x] Balance görüntüleme
- [x] Error/notification handling

### 6. Devnet Entegrasyonu
- [x] Canton Devnet'e bağlantı
- [x] Utility Commercial Agreement DAR
- [x] Splice.Wallet DAR
- [x] SPL token (test)

---

## Kapsam Dışı (OUT OF SCOPE — Bilerek Bırakılan)

| Öğe | Ret Nedeni |
|-----|------------|
| Mainnet deployment | Hackathon için Devnet yeterli |
| Auto Topup implementation | Tasarımda var, kod yok |
| TransferPreapproval automation | Manuel onay MVP'de yeterli |
| Multi-currency/multi-token | Tek SPL yeterli |
| Real payment gateway (Stripe vb.) | Simüle edilmiş settlement |
| KYC/AML integration | Zorunlu değil hackathon için |
| Mobile wallet customization | Loop Wallet kullanılacak |
| Dispute resolution | Basit settlement yeterli |
| Performance optimization | Baseline yeterli |
| Security audit | Süre kısıtlı |
| Multi-operator support | Tek operator MVP |
| WebSocket real-time updates | Basic polling yeterli |
| Historical data/analytics | Sadece aktif state |

---

## Klasör Yapısı Önerisi

```
Canton_Subscription_Protocol/
├── docs/
│   ├── research/
│   │   ├── source-map.md
│   │   ├── architecture-decision.md
│   │   ├── ledger-flows.md
│   │   └── hackathon-scope.md
│   └── api/
│       └── README.md
├── src/
│   ├── backend/                    # Go service
│   │   ├── cmd/
│   │   │   └── server/
│   │   │       └── main.go
│   │   ├── internal/
│   │   │   ├── api/               # REST handlers
│   │   │   │   ├── handlers.go
│   │   │   │   └── middleware.go
│   │   │   ├── canton/            # Canton gRPC client
│   │   │   │   ├── client.go
│   │   │   │   └── contracts.go
│   │   │   ├── loopsdk/           # Loop SDK client
│   │   │   │   └── client.go
│   │   │   ├── subscription/      # Business logic
│   │   │   │   ├── service.go
│   │   │   │   └── billing.go
│   │   │   └── models/
│   │   │       └── types.go
│   │   ├── go.mod
│   │   └── go.sum
│   ├── frontend/                  # React/Next.js
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── page.tsx       # Dashboard
│   │   │   │   ├── subscribe/
│   │   │   │   └── layout.tsx
│   │   │   ├── components/
│   │   │   │   ├── WalletConnect.tsx
│   │   │   │   ├── OfferCard.tsx
│   │   │   │   ├── TopupModal.tsx
│   │   │   │   └── BillingHistory.tsx
│   │   │   ├── hooks/
│   │   │   │   └── useLoopSDK.ts
│   │   │   └── lib/
│   │   │       └── api.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── contracts/                 # DAML source (reference)
│   │   └── README.md             # Hangi DAR'ların kullanıldığı
│   └── scripts/
│       ├── deploy.sh             # Devnet deployment
│       └── demo.sh               # Demo scenario runner
├── .env.example
├── README.md
└── SPEC.md
```

---

## Demo Senaryosu (Baştan Sona)

### Ön Koşullar
1. Canton Devnet çalışıyor (localhost:6865 veya remote)
2. Backend service çalışıyor (localhost:8080)
3. Frontend çalışıyor (localhost:3000)
4. Test SPL token'lar mevcut (operator account)

### Timeline

```
T+0:00  [SETUP]
        - Backend start: "Canton Subscription Protocol Server started"
        - Operator party active: "operator@party"
        - Devnet sync: "Connected to Canton"

T+0:30  [SUBSCRIBER CONNECT]
        - User opens frontend
        - "Connect Wallet" butonu → QR code gösteriliyor
        - User Loop Wallet'ı açıp QR'ı tarıyor
        - Bağlantı başarılı: "Welcome, subscriber@party"
        - Frontend: "Balance: 0 SPL"

T+1:00  [SUBSCRIBE + DEPOSIT]
        - Backend otomatik offer oluşturuyor
        - Frontend: "New subscription offer: 10 SPL/month"
        - User "Subscribe + Deposit 50 SPL" butonuna basıyor
        - Loop Wallet transaction confirmation gösteriyor
        - User imzalıyor
        - TX onay: "CommercialAgreement active"
        - Frontend: "Balance: 50 SPL | Subscription: Active"

T+2:00  [FIRST BILLING (simüle 1dk = 1ay)]
        - Backend cron tetikleniyor
        - BillBaseFee çağrılıyor
        - Invoice oluşuyor
        - Settlement: 50-10=40 SPL
        - Backend log: "Billed 10 SPL from subscriber@party"
        - Frontend: "Balance: 40 SPL | Last billed: 10 SPL"

T+3:00  [INSUFFICIENT BALANCE]
        - Backend tekrar billing yapıyor
        - 40-10=30 SPL olacak, yeterli... (devam ederse)
        - VEYA: Demo için balance düşürülür
        - Settlement FAIL: "Insufficient balance"
        - Backend log: "Billing failed: insufficient balance"
        - Frontend alert: "⚠️ Please top up to maintain subscription"

T+4:00  [MANUAL TOPUP]
        - User "Topup 25 SPL" butonuna basıyor
        - Transaction imzalanıyor
        - Yeni balance: 30+25=55 SPL
        - Frontend: "Balance: 55 SPL"

T+5:00  [SUCCESSFUL BILLING]
        - Backend tekrar billing yapıyor
        - Settlement: 55-10=45 SPL
        - Receipt oluşuyor
        - Frontend: "Balance: 45 SPL | Status: ✓ Active"
        - Backend log: "Subscription healthy"
```

---

## Başarı Kriterleri (Success Metrics)

| Kriter | Hedef | Ölçüm |
|--------|-------|-------|
| Onboarding flow | < 2 dakika | Demo sırasında |
| Transaction latency | < 5 saniye | TX confirmation |
| Billing accuracy | %100 | Devnet settlement |
| Error handling | Tüm error state'ler yakalanır | Console log |
| UI responsiveness | < 1 sn response | User perception |

---

## Sonraki Adımlar (Next Implementation Plan)

### Faz 1: Temel Altyapı ✓ (Planlama)
- [x] Kaynak araştırması
- [x] Mimari kararlar
- [x] Ledger akışları
- [x] Hackathon scope tanımı
- [x] Klasör yapısı taslağı

### Faz 2: Backend Core (TODO)
- [ ] go-wallet-daml client setup
- [ ] Canton gRPC connection
- [ ] Loop SDK server-side integration
- [ ] Subscription service skeleton
- [ ] Basic REST API

### Faz 3: Canton Contract Layer (TODO)
- [ ] Utility Commercial Agreement DAR load
- [ ] Contract ID'leri tespit
- [ ] Choice invocation helpers
- [ ] Event subscription (update service)

### Faz 4: Frontend Core (TODO)
- [ ] Next.js setup
- [ ] Loop SDK integration
- [ ] Wallet connect flow
- [ ] Basic UI components

### Faz 5: Business Logic Wiring (TODO)
- [ ] Offer → Accept → Topup pipeline
- [ ] Billing cron job
- [ ] Error handling + notifications
- [ ] Balance sync

### Faz 6: Demo Polish (TODO)
- [ ] Loading states
- [ ] Error messages
- [ ] Transaction history view
- [ ] Demo script finalizasyonu

### Faz 7: Test + Deploy (TODO)
- [ ] Devnet deployment
- [ ] E2E smoke test
- [ ] Demo rehearsal

---

## Riskler ve Azaltmalar

| Risk | Olasılık | Etki | Azaltma |
|------|----------|------|---------|
| Devnet erişim sorunu | Orta | Yüksek | Local Canton container alternatifi |
| Loop SDK dokümantasyon yetersiz | Düşük | Orta | go-wallet-daml ile fallback |
| DAR versiyon uyumsuzluğu | Orta | Orta | Sabit versiyon kullanımı |
| TX timeout | Düşük | Orta | Retry logic + timeout handling |
| Frontend-Backend CORS | Düşük | Düşük | Dev proxy kullanımı |
