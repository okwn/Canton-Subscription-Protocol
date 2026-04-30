/**
 * Ledger Mappers — Maps between raw DAML JSON and normalized ledger types
 *
 * DAML-LF values use a specific JSON encoding that must be mapped
 * to TypeScript native types.
 */

import type {
  CantonContractId,
  CantonPackageRef,
  CantonTemplateRef,
  CantonEvent,
  CantonTransaction,
  Holding,
  Asset,
  CommercialAgreementOffer,
  CommercialAgreement,
  CommercialAgreementInvoice,
  CommercialAgreementSettlement,
  CommercialAgreementReceipt,
  TopupState,
  TransferPreapproval,
} from './ledger-types';
import { UTILITY_COMMERCIAL, SPLICE_WALLET } from './config';
import type {
  UnsupportedTemplateError,
  UnsupportedPackageError,
  ContractNotFoundError,
} from '../errors/ledger-errors';

// ============================================
// ASSET CONSTANTS
// ============================================

export const SPL_ASSET: Asset = {
  symbol: 'SPL',
  precision: 8,
  packageRef: SPLICE_WALLET.packageName,
};

// ============================================
// DECIMAL CONVERSION
// DAML Decimal → BigInt (smallest unit)
// ============================================

/**
 * Converts a DAML Decimal string to a BigInt in smallest unit (8 decimals for SPL).
 * e.g., "10.5" → 1050000000n
 */
export function decimalToBigInt(decimal: string, precision: number = 8): bigint {
  const [whole, fraction = ''] = decimal.split('.');
  const paddedFraction = fraction.padEnd(precision, '0').slice(0, precision);
  return BigInt(whole + paddedFraction);
}

/**
 * Converts a BigInt (smallest unit) to a Decimal string.
 * e.g., 1050000000n → "10.50000000"
 */
export function bigIntToDecimal(value: bigint, precision: number = 8): string {
  const str = value.toString().padStart(precision + 1, '0');
  const whole = str.slice(0, -precision) || '0';
  const fraction = str.slice(-precision);
  return `${whole}.${fraction}`.replace(/\.?0+$/, '') || '0';
}

/**
 * Converts BigInt SPL to user-friendly number.
 */
export function splToNumber(spl: bigint): number {
  return Number(spl) / 1e8;
}

// ============================================
// CONTRACT ID
// ============================================

export function parseContractId(raw: string | { contractId: string }): CantonContractId {
  const value = typeof raw === 'string' ? raw : raw.contractId;
  return { value };
}

// ============================================
// TEMPLATE / PACKAGE RESOLUTION
// ============================================

export function resolveTemplate(
  templateName: string,
  packageName?: string
): CantonTemplateRef {
  // Try to match known templates
  const allTemplates: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(UTILITY_COMMERCIAL.templates).map(([k, v]) => [v, UTILITY_COMMERCIAL.packageName])
    ),
    ...Object.fromEntries(
      Object.entries(SPLICE_WALLET.templates).map(([k, v]) => [v, SPLICE_WALLET.packageName])
    ),
  };

  const resolvedPackage = packageName ?? allTemplates[templateName];

  if (!resolvedPackage) {
    throw new Error(`Unsupported template: ${templateName}`) as UnsupportedTemplateError;
  }

  return {
    templateName,
    packageId: resolvedPackage, // In real code, resolve to actual package ID via package service
  };
}

// ============================================
// HOLDING MAPPER
// ============================================

interface RawHolding {
  id: { contractId: string };
  accountKey: { unpacked: string };
  accountId: { unpacked: string };
  asset: {
    symbol: string;
    primerefs: string[];
  };
  amount: string; // Decimal string
  accountParty: string;
}

/**
 * Maps raw DAML Holding contract to normalized Holding type.
 */
export function mapHolding(raw: RawHolding): Holding {
  return {
    id: parseContractId(raw.id.contractId),
    accountId: raw.accountId.unpacked,
    asset: {
      symbol: raw.asset.symbol,
      precision: 8,
      packageRef: raw.asset.primerefs[0] ?? SPLICE_WALLET.packageName,
    },
    amount: decimalToBigInt(raw.amount),
    party: raw.accountParty,
    accountKey: raw.accountKey.unpacked,
  };
}

// ============================================
// COMMERCIAL AGREEMENT MAPPERS
// ============================================

interface RawCommercialAgreementOffer {
  id: { contractId: string };
  operator: string;
  subscriber: string;
  feeAmount: string; // Decimal string
  billingPeriodDays: number;
  initialDeposit: string;
  offerId: string;
  createdAt: string;
  agreementStatus: string;
}

export function mapCommercialAgreementOffer(raw: RawCommercialAgreementOffer): CommercialAgreementOffer {
  const status = raw.agreementStatus === '0' ? 'open'
    : raw.agreementStatus === '1' ? 'accepted'
    : 'cancelled';

  return {
    id: parseContractId(raw.id.contractId),
    operator: raw.operator,
    subscriber: raw.subscriber,
    feeAmount: decimalToBigInt(raw.feeAmount),
    billingPeriodDays: raw.billingPeriodDays,
    initialDeposit: decimalToBigInt(raw.initialDeposit),
    offerId: raw.offerId,
    createdAt: raw.createdAt,
    status: status as 'open' | 'accepted' | 'cancelled',
  };
}

interface RawCommercialAgreement {
  id: { contractId: string };
  operator: string;
  subscriber: string;
  feeAmount: string;
  billingPeriodDays: number;
  agreementStatus: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
}

export function mapCommercialAgreement(raw: RawCommercialAgreement): CommercialAgreement {
  const status = raw.agreementStatus === '0' ? 'active'
    : raw.agreementStatus === '1' ? 'paused'
    : 'cancelled';

  return {
    id: parseContractId(raw.id.contractId),
    operator: raw.operator,
    subscriber: raw.subscriber,
    feeAmount: decimalToBigInt(raw.feeAmount),
    billingPeriodDays: raw.billingPeriodDays,
    status: status as 'active' | 'paused' | 'cancelled',
    currentPeriodStart: raw.currentPeriodStart,
    currentPeriodEnd: raw.currentPeriodEnd,
    createdAt: raw.createdAt,
  };
}

interface RawCommercialAgreementInvoice {
  id: { contractId: string };
  operator: string;
  subscriber: string;
  agreementId: string;
  amount: string;
  dueDate: string;
  invoiceStatus: string;
  createdAt: string;
}

export function mapCommercialInvoice(raw: RawCommercialAgreementInvoice): CommercialAgreementInvoice {
  const status = raw.invoiceStatus === '0' ? 'pending'
    : raw.invoiceStatus === '1' ? 'settled'
    : raw.invoiceStatus === '2' ? 'failed'
    : 'cancelled';

  return {
    id: parseContractId(raw.id.contractId),
    operator: raw.operator,
    subscriber: raw.subscriber,
    agreementId: raw.agreementId,
    amount: decimalToBigInt(raw.amount),
    dueDate: raw.dueDate,
    status: status as 'pending' | 'settled' | 'failed' | 'cancelled',
    createdAt: raw.createdAt,
  };
}

interface RawCommercialSettlement {
  id: { contractId: string };
  invoiceId: string;
  amount: string;
  settledAt: string;
}

export function mapCommercialSettlement(raw: RawCommercialSettlement): CommercialAgreementSettlement {
  return {
    id: parseContractId(raw.id.contractId),
    invoiceId: raw.invoiceId,
    amount: decimalToBigInt(raw.amount),
    settledAt: raw.settledAt,
  };
}

interface RawCommercialReceipt {
  id: { contractId: string };
  subscriber: string;
  operator: string;
  amount: string;
  settledAt: string;
  transactionId: string;
}

export function mapCommercialReceipt(raw: RawCommercialReceipt): CommercialAgreementReceipt {
  return {
    id: parseContractId(raw.id.contractId),
    subscriber: raw.subscriber,
    operator: raw.operator,
    amount: decimalToBigInt(raw.amount),
    settledAt: raw.settledAt,
    txId: raw.transactionId,
  };
}

// ============================================
// TOPUP STATE MAPPER
// ============================================

interface RawTopupState {
  id: { contractId: string };
  subscriberParty: string;
  operatorParty: string;
  thresholdAmount: string;
  topupAmount: string;
  autoTopupEnabled: boolean;
}

export function mapTopupState(raw: RawTopupState): TopupState {
  return {
    id: parseContractId(raw.id.contractId),
    subscriberParty: raw.subscriberParty,
    operatorParty: raw.operatorParty,
    threshold: decimalToBigInt(raw.thresholdAmount),
    topupAmount: decimalToBigInt(raw.topupAmount),
    enabled: raw.autoTopupEnabled,
  };
}

// ============================================
// TRANSFER PREAPPROVAL MAPPER
// ============================================

interface RawTransferPreapproval {
  id: { contractId: string };
  from: string;
  to: string;
  maxAmount: string;
  expiresAt: { tag: string; value: string } | null;
}

export function mapTransferPreapproval(raw: RawTransferPreapproval): TransferPreapproval {
  return {
    id: parseContractId(raw.id.contractId),
    from: raw.from,
    to: raw.to,
    maxAmount: decimalToBigInt(raw.maxAmount),
    expiresAt: raw.expiresAt?.value,
  };
}

// ============================================
// TRANSACTION MAPPER
// ============================================

export function mapTransactionEvents(raw: {
  transactionId: string;
  effectiveAt: string;
  events: Array<{
    event: {
      created?: { contractId: string; templateId: string; argument: Record<string, unknown> };
      archived?: { contractId: string; templateId: string };
      exercised?: { contractId: string; templateId: string; choice: string; argument: Record<string, unknown> };
    };
  }>;
}): CantonTransaction {
  return {
    commandId: raw.transactionId,
    transactionId: raw.transactionId,
    effectiveAt: raw.effectiveAt,
    events: raw.events.map((e) => {
      const event = e.event;
      if (event.created) {
        return {
          eventType: 'created' as const,
          contractId: event.created.contractId,
          template: resolveTemplate(event.created.templateId.split(':')[1] ?? event.created.templateId),
          party: '', // DAML doesn't always provide this directly
          arguments: event.created.argument,
        };
      }
      if (event.archived) {
        return {
          eventType: 'archived' as const,
          contractId: event.archived.contractId,
          template: resolveTemplate(event.archived.templateId.split(':')[1] ?? event.archived.templateId),
          party: '',
        };
      }
      if (event.exercised) {
        return {
          eventType: 'exercised' as const,
          contractId: event.exercised.contractId,
          template: resolveTemplate(event.exercised.templateId.split(':')[1] ?? event.exercised.templateId),
          party: '',
          choice: event.exercised.choice,
          arguments: event.exercised.argument,
        };
      }
      throw new Error('Unknown event type');
    }),
  };
}
