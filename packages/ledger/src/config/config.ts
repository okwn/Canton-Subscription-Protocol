/**
 * Ledger Configuration — Environment-based
 *
 * All values are read from environment variables with sensible defaults.
 * No secrets are logged or exposed in error messages.
 */

import type { LedgerNetwork } from '@canton/shared';

export interface LedgerConfig {
  // Network
  network: LedgerNetwork;
  ledgerId: string;
  participantId: string;
  grpcAddress: string;

  // Operator (merchant) party
  operatorPartyId: string;

  // DSO (Decentralized Service Operator) party — required for Utility Commercial
  dsoPartyId: string;

  // Utility operator backend URL (for Loop SDK server-side)
  utilityOperatorBackendUrl: string;

  // Lighthouse Explorer API URL (read-only, no secrets)
  lighthouseExplorerUrl: string;

  // Loop SDK browser options
  loopSdk: {
    appUrl: string;
    networkName: string;
  };

  // Timeouts (ms)
  timeouts: {
    submission: number;
    confirmation: number;
    session: number;
  };

  // Retry settings
  retry: {
    maxAttempts: number;
    baseDelayMs: number;
    maxDelayMs: number;
  };
}

function getEnv(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function getNumberEnv(key: string, fallback: number): number {
  const val = process.env[key];
  if (val === undefined) return fallback;
  const parsed = Number(val);
  if (isNaN(parsed)) return fallback;
  return parsed;
}

export function createLedgerConfig(): LedgerConfig {
  const network = (getEnv('LEDGER_NETWORK', 'DEVNET').toUpperCase()) as LedgerNetwork;

  const networkDefaults: Record<string, { grpcAddress: string; ledgerId: string; lighthouseExplorerUrl: string }> = {
    DEVNET: {
      grpcAddress: 'localhost:6865',
      ledgerId: 'devnet',
      lighthouseExplorerUrl: 'https://lighthouse.cantonloop.com',
    },
    TESTNET: {
      grpcAddress: 'testnet.cantonnetwork.io:6865',
      ledgerId: 'testnet',
      lighthouseExplorerUrl: 'https://lighthouse.cantonloop.com',
    },
    MAINNET: {
      grpcAddress: 'mainnet.cantonnetwork.io:6865',
      ledgerId: 'mainnet',
      lighthouseExplorerUrl: 'https://lighthouse.cantonloop.com',
    },
  };

  const defaults = networkDefaults[network] ?? networkDefaults['DEVNET']!;

  return {
    network,
    ledgerId: getEnv('CANTON_LEDGER_ID', defaults.ledgerId),
    participantId: getEnv('CANTON_PARTICIPANT', 'default'),
    grpcAddress: getEnv('CANTON_GRPC_ADDRESS', defaults.grpcAddress),

    // Operator — from env, no default (must be set)
    operatorPartyId: getEnv('OPERATOR_PARTY', 'operator'),

    // DSO — Utility Commercial requires this party as a disclosed server
    dsoPartyId: getEnv('DSO_PARTY_ID', 'dso'),

    // Loop SDK backend
    utilityOperatorBackendUrl: getEnv('UTILITY_OPERATOR_BACKEND_URL', 'https://api.cantonloop.com'),

    // Lighthouse (read-only explorer)
    lighthouseExplorerUrl: getEnv('LIGHTHOUSE_API_URL', defaults.lighthouseExplorerUrl),

    loopSdk: {
      appUrl: getEnv('LOOP_SDK_APP_URL', 'https://loop.canton'),
      networkName: network.toLowerCase(),
    },

    timeouts: {
      submission: getNumberEnv('LEDGER_TIMEOUT_SUBMISSION_MS', 10000),
      confirmation: getNumberEnv('LEDGER_TIMEOUT_CONFIRMATION_MS', 30000),
      session: getNumberEnv('LEDGER_SESSION_TIMEOUT_MS', 300000),
    },

    retry: {
      maxAttempts: getNumberEnv('LEDGER_RETRY_MAX_ATTEMPTS', 3),
      baseDelayMs: getNumberEnv('LEDGER_RETRY_BASE_DELAY_MS', 1000),
      maxDelayMs: getNumberEnv('LEDGER_RETRY_MAX_DELAY_MS', 30000),
    },
  };
}

// Singleton
let _config: LedgerConfig | null = null;

export function getLedgerConfig(): LedgerConfig {
  if (!_config) {
    _config = createLedgerConfig();
  }
  return _config;
}

// ============================================
// NETWORK-SPECIFIC PACKAGE/TEMPLATE CONSTANTS
// ============================================

/**
 * Template and package names used in the Utility Commercial Agreement.
 * These are the canonical names used in the utility-commercial DAR.
 */
export const UTILITY_COMMERCIAL = {
  packageName: 'UtilityCommercial',
  templates: {
    CommercialAgreementOffer: 'CommercialAgreementOffer',
    CommercialAgreementOfferAcceptAndTopup: 'CommercialAgreementOffer_AcceptAndTopup',
    CommercialAgreement: 'CommercialAgreement',
    CommercialAgreementBillBaseFee: 'CommercialAgreement_BillBaseFee',
    CommercialAgreementInvoice: 'CommercialAgreementInvoice',
    CommercialAgreementSettlement: 'CommercialAgreementSettlement',
    CommercialAgreementReceipt: 'CommercialAgreementReceipt',
    CommercialAgreementRevoke: 'CommercialAgreement_Revoke',
  },
} as const;

/**
 * Template and package names for Splice built-in contracts.
 * These are available in the Splice AMulet token standard.
 */
export const SPLICE_WALLET = {
  packageName: 'SpliceWallet',
  templates: {
    Holding: 'Holding',
    TopUpState: 'TopUpState',
    TransferOffer: 'TransferOffer',
    TransferPreapproval: 'TransferPreapproval',
    MintingDelegation: 'MintingDelegation',
  },
} as const;

/**
 * All supported packages by this integration.
 */
export const SUPPORTED_PACKAGES = {
  [UTILITY_COMMERCIAL.packageName]: UTILITY_COMMERCIAL,
  [SPLICE_WALLET.packageName]: SPLICE_WALLET,
} as const;

export type SupportedPackage = keyof typeof SUPPORTED_PACKAGES;
export type SupportedTemplate<P extends SupportedPackage = SupportedPackage> =
  (typeof SUPPORTED_PACKAGES)[P]['templates'][keyof (typeof SUPPORTED_PACKAGES)[P]['templates']];
