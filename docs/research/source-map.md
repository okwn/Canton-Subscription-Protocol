# Kaynak Haritası — Canton Subscription Protocol

## Araştırılan Kaynaklar

### 1. Digital Asset Dokümantasyonu
- **URL**: https://docs.digitalasset.com/build/3.5/index.html
- **İçerik**: DAML 3.5 platform kılavuzu, Canton entegrasyon rehberi
- **İlgili Bölümler**:
  - Multi-party authorization pattern'ları
  - Commercial agreement temelleri (Propose/Accept, Multiple Party Agreement)
  - Locking pattern'ları
  - External signing

### 2. Canton Network Developer Resources
- **URL**: https://www.canton.network/developer-resources
- **İçerik**: SDK'lar, araçlar, entegrasyon noktaları
- **İlgili Bölümler**:
  - Go-DAML SDK (go-daml)
  - Wallet SDK (go-wallet-daml)
  - Loop Wallet (Five North)
  - Token standard (CIP-56 Amulets)
  - RPC servis sağlayıcıları

### 3. Sync.global (Global Synchronizer)
- **URL**: https://docs.sync.global/
- **İçerik**: Splice platform, Canton Network utilities
- **İlgili Bölümler**:
  - Ledger API ve Scan API
  - Token Standard API (CIP-0056)
  - Splice HTTP API
  - DAML Modelleri: splice-amulet, splice-wallet, splice-dso-governance
  - Wallet API: BuyTrafficRequest, MintingDelegation, TopUpState, TransferOffer, TransferPreapproval
  - Credential, Registry, Collateral, Commercials uygulamaları

### 4. go-daml
- **URL**: https://github.com/noders-team/go-daml
- **İçerik**: Go SDK for DAML Canton ledgers
- **İlgili Bölümler**:
  - gRPC tabanlı ledger client
  - Type-safe code generation
  - Command submission, event querying
  - Update service (ledger subscription)
  - Package ve party management

### 5. go-wallet-daml
- **URL**: https://github.com/noders-team/go-wallet-daml
- **İçerik**: Wallet uygulamaları için Go SDK
- **İlgili Bölümler**:
  - Token operations (mint, transfer, burn, lock/unlock)
  - Amulet (Splice token) desteği
  - Multi-party authorization
  - OAuth2 + JWT + Ed25519 auth
  - Canton sandbox testing desteği

### 6. Lighthouse API (5N Canton Explorer)
- **URL**: https://lighthouse.cantonloop.com/swagger/index.html#/
- **İçerik**: Blockchain explorer API (read-only)
- **Kısıt**: Kullanıcı/party registration, wallet operations, commercial agreements YOK
- **Mevcut Endpoints**: /auth/*, /parties/*, /tokens/*, /governance/*, /rounds/*, /validators/*

### 7. Loop SDK
- **URL**: https://docs.fivenorth.io/loop-sdk/overview/
- **İçerik**: dApp ↔ Loop Wallet entegrasyon SDK
- **İlgili Bölümler**:
  - QR code ile wallet bağlantısı
  - DAML transaction imzalama ve gönderme
  - Active contract sorgulama
  - Server-side signing akışı
  - Splice built-in ve Utility DAR dosyaları desteği

### 8. Digital Asset Utilities Devnet
- **URL**: https://docs.digitalasset.com/utilities/devnet/index.html
- **İçerik**: Utilities platform, commercial agreement modelleri
- **İlgili Bölümler**:
  - Commercial Agreement modelleri
  - Credential, Registry, Collateral utility'leri
  - Paid credentials ve service monetization
  - Commercials API

### 9. Fivenorth-io GitHub
- **URL**: https://github.com/fivenorth-io
- **Repolar**:
  - loop-sdk (TypeScript)
  - canton-exporter (Go)
  - tokenlist
  - id-sdk
  - rei (signing server)
  - splice-extra
  - canton-kms-driver

### 10. AppsFactory Hackathons
- **URL**: https://appsfactory.cc/hackathons
- **Durum**: Sayfa içeriği yüklenemedi (shell only)

---

## Kaynak Özeti Matrix

| Kaynak | Tip | Kullanım Alanı | Erişim Durumu |
|--------|-----|----------------|---------------|
| DAML Docs | Referans | Contract model, pattern'lar | OK |
| Canton Network | Platform | Altyapı | OK |
| Sync.global | Dokümantasyon | API referans, DAML modelleri | OK |
| go-daml | SDK | Backend ↔ Canton | OK |
| go-wallet-daml | SDK | Wallet implementation | OK |
| Loop SDK | SDK | Frontend ↔ Wallet ↔ Canton | OK |
| Lighthouse API | Explorer | Read-only blockchain data | Sınırlı |
| Utilities Devnet | Platform | Commercial contracts | OK |
| Fivenorth repos | Kod | Loop SDK, signing server | OK |

---

## Kritik Çıkarımlar

1. **Commercial AgreementDAR dosyası Utilities içinde mevcut** — sıfırdan yazmaya gerek yok
2. **Loop SDK + Loop Wallet = dApp → Canton kritik yol** — QR bağlantı, transaction imzalama
3. **go-wallet-daml** — Backend'in Canton'a doğrudan bağlanması için gereken SDK
4. **Splice.Wallet** DAR'ı zaten topup, transfer preapproval içeriyor — tekrar kullan
5. **Subscription pattern yok hazır** — Commercial Agreement üzerine inşa edilmeli
6. **Lighthouse API read-only** — Kullanıcı kaydı, wallet işlemleri için kullanılamaz
