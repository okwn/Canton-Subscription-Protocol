import type { CantonContract } from '../canton';

/**
 * Commercial Agreement templates from Utility Commercial DAR
 *
 * These match the DAML templates in utility-commercial DAR:
 * - CommercialAgreementOffer
 * - CommercialAgreementOffer_AcceptAndTopup
 * - CommercialAgreement
 * - CommercialAgreementInvoice
 * - CommercialAgreementSettlement
 * - CommercialAgreementReceipt
 */

export interface CommercialOfferParams {
  operator: string;
  subscriber: string;
  feeAmount: number;
  billingPeriodDays: number;
  initialDeposit: number;
  offerId?: string;
}

export interface CommercialAcceptParams {
  topupAmount: number;
}

export interface BillBaseFeeParams {
  invoiceId?: string;
  feeAmount: number;
}

export interface CommercialAgreementContract extends CantonContract {
  template: 'CommercialAgreement';
  payload: {
    operator: string;
    subscriber: string;
    feeAmount: number;
    billingPeriodDays: number;
    status: 'active' | 'paused' | 'cancelled';
    createdAt: string;
  };
}

export interface CommercialInvoiceContract extends CantonContract {
  template: 'CommercialAgreementInvoice';
  payload: {
    operator: string;
    subscriber: string;
    agreementId: string;
    amount: number;
    dueDate: string;
    status: 'pending' | 'settled' | 'failed';
  };
}

export interface CommercialSettlementContract extends CantonContract {
  template: 'CommercialAgreementSettlement';
  payload: {
    invoiceId: string;
    amount: number;
    settledAt: string;
  };
}

export interface CommercialReceiptContract extends CantonContract {
  template: 'CommercialAgreementReceipt';
  payload: {
    subscriber: string;
    amount: number;
    settledAt: string;
    txId: string;
  };
}

export type CommercialContract =
  | CommercialAgreementContract
  | CommercialInvoiceContract
  | CommercialSettlementContract
  | CommercialReceiptContract;

export class CommercialAgreementAdapter {
  private cantonClient: unknown;

  constructor(cantonClient: unknown) {
    this.cantonClient = cantonClient;
  }

  async createOffer(params: CommercialOfferParams): Promise<string> {
    // Create CommercialAgreementOffer via Canton
    throw new Error('Not implemented - requires CantonClient integration');
  }

  async acceptOfferWithTopup(
    offerId: string,
    params: CommercialAcceptParams
  ): Promise<{ agreementId: string; topupTxId: string }> {
    // Exercise CommercialAgreementOffer_AcceptAndTopup choice
    throw new Error('Not implemented');
  }

  async billSubscriber(
    agreementId: string,
    params: BillBaseFeeParams
  ): Promise<{ invoiceId: string }> {
    // Exercise CommercialAgreement_BillBaseFee choice
    throw new Error('Not implemented');
  }

  async settleInvoice(invoiceId: string): Promise<{ settlementId: string }> {
    // Exercise CommercialAgreementInvoice_Settle choice
    throw new Error('Not implemented');
  }

  async getActiveAgreements(operator: string): Promise<CommercialAgreementContract[]> {
    throw new Error('Not implemented');
  }

  async getPendingInvoices(subscriber: string): Promise<CommercialInvoiceContract[]> {
    throw new Error('Not implemented');
  }
}

export function createCommercialAdapter(cantonClient: unknown): CommercialAgreementAdapter {
  return new CommercialAgreementAdapter(cantonClient);
}
