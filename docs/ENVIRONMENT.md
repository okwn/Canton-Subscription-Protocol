# Environment Variables

## API (apps/api)

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `3001` | HTTP port |
| `NODE_ENV` | `development` | Logging level (production=info) |
| `DATABASE_URL` | — | **Required.** PostgreSQL connection string |
| `FRONTEND_URL` | `http://localhost:3000` | CORS origin |
| `LIGHTHOUSE_API_URL` | `https://lighthouse.cantonloop.com` | Explorer API base |

## Worker (apps/worker)

| Variable | Default | Description |
|----------|---------|-------------|
| `WORKER_PORT` | `3002` | Health server port |
| `BILLING_INTERVAL_MS` | `60000` | Cycle interval (1 min) |
| `BILLING_MODE` | `dry-run` | `dry-run` or `live-run` |
| `DATABASE_URL` | — | **Required.** PostgreSQL connection string |
| `LIGHTHOUSE_API_URL` | `https://lighthouse.cantonloop.com` | Explorer API base |
| `CANTON_LEDGER_ID` | `devnet` | Canton ledger ID |
| `CANTON_GRPC_ADDRESS` | `localhost:6865` | Canton participant gRPC |

## Web (apps/web)

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | API base URL |
| `NEXT_PUBLIC_EXPLORER_URL` | `https://lighthouse.cantonloop.com` | Explorer base URL |

## Docker Production

| Variable | Required | Description |
|----------|---------|-------------|
| `POSTGRES_PASSWORD` | Yes | DB password |
| `BILLING_MODE` | No | `dry-run` or `live-run` |
| `OPERATOR_PARTY` | For live ledger | Canton operator party |
| `DSO_PARTY_ID` | For live ledger | DSO party ID |
| `CANTON_LEDGER_ID` | For live ledger | Ledger identifier |
| `CANTON_GRPC_ADDRESS` | For live ledger | gRPC endpoint |
| `LIGHTHOUSE_API_URL` | No | Explorer API |
| `MERCHANT_WEBHOOK_SECRET` | No | HMAC signing secret |
