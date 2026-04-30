# Canton Devnet Setup

This directory contains configuration for connecting to Canton Devnet.

## Quick Start

1. Start Postgres:
```bash
pnpm docker:up
```

2. Set environment variables:
```bash
export CANTON_GRPC_ADDRESS=localhost:6865
export CANTON_LEDGER_ID=devnet
export OPERATOR_PARTY=operator
```

3. Run migrations:
```bash
pnpm db:migrate
```

4. Start services:
```bash
pnpm dev
```

## Canton Devnet Options

### Option 1: Remote Devnet
Use the public Canton Devnet endpoint (contact team for access).

### Option 2: Local Canton Container
See [Canton documentation](https://docs.digitalasset.com/) for local development setup.

### Option 3: Docker Compose (Advanced)
See Digital Asset's official Canton Docker images.
