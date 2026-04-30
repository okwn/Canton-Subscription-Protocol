/**
 * Ledger Types — Normalized types for Canton ledger objects
 *
 * These are the canonical types used throughout the ledger integration.
 * Raw DAML-LF types are mapped to these via ledger-mappers.
 */

import type { LedgerNetwork } from '@canton/shared';

// ============================================
// PARTIES
// ============================================

export interface Party {
  partyId: string;
  displayName?: string;
  isLocal: boolean;
}

// ============================================
// CONTRACT CORE
// ============================================

export interface CantonContractId {
  /** Full contract ID string from Canton (e.g., "cid:1234567890...") */
  value: string;
}

export interface CantonPackageRef {
  packageId: string;
  packageName?: string; // human-readable if known
}

export interface CantonTemplateRef {
  packageId: string;
  templateName: string;
}

export interface CantonContract {
  id: CantonContractId;
  template: CantonTemplateRef;
  signatories: string[];
  observers: string[];
  key?: string; // contract key if defined
  createdAt: string; // Canton ledger time
  archivedAt?: string;
}

export interface CantonTransaction {
  commandId: string;
  transactionId: string; // tx hash
  effectiveAt: string;
  events: CantonEvent[];
}

export interface CantonEvent {
  eventType: 'created' | 'archived' | 'exercised';
  contractId: string;
  template: CantonTemplateRef;
  party: string;
  choice?: string;
  arguments?: Record<string, unknown>;
}

// ============================================
// HOLDINGS & TOKEN
// ============================================

export interface Holding {
  id: CantonContractId;
  accountId: string;
  asset: Asset;
  amount: bigint; // in smallest unit (SPL = 8 decimals)
  party: string; // owner
  accountKey: string;
}

export interface Asset {
  symbol: string; // e.g., 'SPL', 'USDC'
  precision: number; // decimals (SPL = 8)
  packageRef: string;
}

// ============================================
// COMMERCIAL AGREEMENT (normalized)
// ============================================

export interface CommercialAgreementOffer {
  id: CantonContractId;
  operator: string;
  subscriber: string;
  feeAmount: bigint; // SPL in smallest unit
  billingPeriodDays: number;
  initialDeposit: bigint;
  offerId: string;
  createdAt: string;
  status: 'open' | 'accepted' | 'cancelled';
}

export interface CommercialAgreement {
  id: CantonContractId;
  operator: string;
  subscriber: string;
  feeAmount: bigint;
  billingPeriodDays: number;
  status: 'active' | 'paused' | 'cancelled';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
}

export interface CommercialAgreementInvoice {
  id: CantonContractId;
  operator: string;
  subscriber: string;
  agreementId: string;
  amount: bigint;
  dueDate: string;
  status: 'pending' | 'settled' | 'failed' | 'cancelled';
  createdAt: string;
}

export interface CommercialAgreementSettlement {
  id: CantonContractId;
  invoiceId: string;
  amount: bigint;
  settledAt: string;
}

export interface CommercialAgreementReceipt {
  id: CantonContractId;
  subscriber: string;
  operator: string;
  amount: bigint;
  settledAt: string;
  txId: string;
}

// ============================================
// WALLET
// ============================================

export interface WalletInfo {
  partyId: string;
  displayName?: string;
  balanceSPL: bigint;
  holdings: Holding[];
  network: LedgerNetwork;
}

export interface TopupState {
  id: CantonContractId;
  subscriberParty: string;
  operatorParty: string;
  threshold: bigint;
  topupAmount: bigint;
  enabled: boolean;
}

export interface TransferPreapproval {
  id: CantonContractId;
  from: string;
  to: string;
  maxAmount: bigint;
  expiresAt?: string;
}

// ============================================
// SUBMISSION
// ============================================

export interface CommandSubmission {
  commandId: string; // idempotency key
  template: CantonTemplateRef;
  choice: string;
  arguments: Record<string, unknown>;
  parties: string[]; // required explicit parties
  ledgerTime?: string;
  timeoutMs?: number;
}

export interface CommandResult {
  commandId: string;
  transactionId: string;
  status: 'submitted' | 'committed' | 'failed';
  effectiveAt: string;
  events: CantonEvent[];
  error?: string;
}

export interface EstimateResult {
  commandId: string;
  estimatedFee: bigint; // in SPL
  preflightChecks: PreflightCheck[];
}

export interface PreflightCheck {
  name: string;
  passed: boolean;
  message?: string;
}

// ============================================
// LEDGER QUERY
// ============================================

export interface ActiveContractsRequest {
  template: CantonTemplateRef;
  parties?: string[];
  key?: string;
}

export interface ContractQuery {
  template?: CantonTemplateRef;
  partyId?: string;
  activeOnly?: boolean;
}
