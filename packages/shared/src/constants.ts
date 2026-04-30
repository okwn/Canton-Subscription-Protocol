export const APP_NAME = 'Canton Subscription Protocol';
export const APP_VERSION = '0.1.0';

export const SUBSCRIPTION_STATUS = {
  ACTIVE: 'active',
  PAUSED: 'paused',
  CANCELLED: 'cancelled',
  FAILED: 'failed',
} as const;

export const BILLING_STATUS = {
  PENDING: 'pending',
  SETTLED: 'settled',
  FAILED: 'failed',
  REFUNDED: 'refunded',
} as const;

export const LEDGER_NETWORK = {
  DEVNET: 'devnet',
  TESTNET: 'testnet',
  MAINNET: 'mainnet',
} as const;

export const DEFAULT_BILLING_PERIOD_DAYS = 30;
export const DEFAULT_INITIAL_DEPOSIT_SPL = 50;
export const DEFAULT_MONTHLY_FEE_SPL = 10;
