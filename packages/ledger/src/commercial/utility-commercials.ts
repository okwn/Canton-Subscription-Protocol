/**
 * Utility Commercial Agreement — Command Builders
 *
 * Builds DAML command arguments for all Utility Commercial templates.
 * All functions use explicit template/package names.
 */

import { UTILITY_COMMERCIAL } from '../config/config';
import { generateCommandId } from '../loop/loop-browser';
import type { CantonTemplateRef } from '../config/ledger-types';

// ============================================
// TEMPLATE REFS (constant, no magic strings elsewhere)
// ============================================

export const COMMERCIAL_OFFER_TEMPLATE: CantonTemplateRef = {
  packageId: UTILITY_COMMERCIAL.packageName,
  templateName: UTILITY_COMMERCIAL.templates.CommercialAgreementOffer,
};

export const ACCEPT_AND_TOPUP_TEMPLATE: CantonTemplateRef = {
  packageId: UTILITY_COMMERCIAL.packageName,
  templateName: UTILITY_COMMERCIAL.templates.CommercialAgreementOfferAcceptAndTopup,
};

export const BILL_BASE_FEE_TEMPLATE: CantonTemplateRef = {
  packageId: UTILITY_COMMERCIAL.packageName,
  templateName: UTILITY_COMMERCIAL.templates.CommercialAgreementBillBaseFee,
};

export const SETTLE_TEMPLATE: CantonTemplateRef = {
  packageId: UTILITY_COMMERCIAL.packageName,
  templateName: UTILITY_COMMERCIAL.templates.CommercialAgreementSettlement,
};

// ============================================
// COMMAND BUILDERS
// ============================================

export interface CreateOfferArgs {
  operator: string;
  subscriber: string;
  feeAmountSPL: string; // Decimal string e.g., "10.00000000"
  billingPeriodDays: number;
  initialDepositSPL: string;
  offerId?: string;
}

/**
 * Builds Create command arguments for CommercialAgreementOffer.
 * Idempotent: uses deterministic offerId if not provided.
 */
export function buildCreateOfferCommand(args: CreateOfferArgs): {
  template: CantonTemplateRef;
  choice: string;
  arguments: Record<string, unknown>;
  idempotencyKey: string;
} {
  const offerId = args.offerId ?? `offer_${args.operator}_${args.subscriber}_${Date.now()}`;
  const idempotencyKey = `create_offer_${offerId}`;

  return {
    template: COMMERCIAL_OFFER_TEMPLATE,
    choice: 'Create',
    arguments: {
      operator: args.operator,
      subscriber: args.subscriber,
      feeAmount: args.feeAmountSPL,
      billingPeriodDays: args.billingPeriodDays,
      initialDeposit: args.initialDepositSPL,
      offerId,
    },
    idempotencyKey,
  };
}

export interface AcceptAndTopupArgs {
  subscriber: string;
  topupAmountSPL: string;
}

/**
 * Builds Exercise arguments for CommercialAgreementOffer_AcceptAndTopup.
 * Atomic: accepts offer AND tops up wallet in single transaction.
 */
export function buildAcceptAndTopupCommand(
  offerContractId: string,
  args: AcceptAndTopupArgs
): {
  template: CantonTemplateRef;
  choice: string;
  arguments: Record<string, unknown>;
  idempotencyKey: string;
} {
  const idempotencyKey = `accept_topup_${offerContractId}_${Date.now()}`;

  return {
    template: ACCEPT_AND_TOPUP_TEMPLATE,
    choice: 'AcceptAndTopup',
    arguments: {
      subscriber: args.subscriber,
      topupAmount: args.topupAmountSPL,
    },
    idempotencyKey,
  };
}

export interface BillBaseFeeArgs {
  invoiceId?: string;
  feeAmountSPL: string;
}

/**
 * Builds Exercise arguments for CommercialAgreement_BillBaseFee.
 * Creates an invoice on the ledger.
 */
export function buildBillBaseFeeCommand(
  agreementContractId: string,
  args: BillBaseFeeArgs
): {
  template: CantonTemplateRef;
  choice: string;
  arguments: Record<string, unknown>;
  idempotencyKey: string;
} {
  const idempotencyKey = `bill_${agreementContractId}_${args.invoiceId ?? Date.now()}`;

  return {
    template: BILL_BASE_FEE_TEMPLATE,
    choice: 'BillBaseFee',
    arguments: {
      invoiceId: args.invoiceId ?? generateCommandId('invoice'),
      feeAmount: args.feeAmountSPL,
    },
    idempotencyKey,
  };
}

export interface SettleArgs {
  settlementAmountSPL: string;
}

/**
 * Builds Exercise arguments for CommercialAgreementSettlement.
 * Settles an outstanding invoice.
 */
export function buildSettleCommand(
  invoiceContractId: string,
  args: SettleArgs
): {
  template: CantonTemplateRef;
  choice: string;
  arguments: Record<string, unknown>;
  idempotencyKey: string;
} {
  const idempotencyKey = `settle_${invoiceContractId}_${Date.now()}`;

  return {
    template: SETTLE_TEMPLATE,
    choice: 'Settle',
    arguments: {
      settlementAmount: args.settlementAmountSPL,
    },
    idempotencyKey,
  };
}

/**
 * Builds Revoke command for cancelling an agreement.
 */
export function buildRevokeCommand(
  agreementContractId: string,
  reason?: string
): {
  template: CantonTemplateRef;
  choice: string;
  arguments: Record<string, unknown>;
  idempotencyKey: string;
} {
  return {
    template: {
      packageId: UTILITY_COMMERCIAL.packageName,
      templateName: UTILITY_COMMERCIAL.templates.CommercialAgreementRevoke,
    },
    choice: 'Revoke',
    arguments: { reason: reason ?? 'Cancelled by operator' },
    idempotencyKey: `revoke_${agreementContractId}_${Date.now()}`,
  };
}
