/**
 * Ledger Service Interfaces — Used by API and Worker
 */

import type {
  CommercialAgreement,
  CommercialAgreementOffer,
  CommercialAgreementInvoice,
  WalletInfo,
} from './config/ledger-types';

export interface ILedgerService {
  /** Submit DAML command, return tx hash */
  submitCommand(args: {
    template: string;
    choice: string;
    contractId?: string;
    arguments: Record<string, unknown>;
    parties: string[];
    idempotencyKey: string;
  }): Promise<{ txHash: string; status: 'submitted' | 'committed' }>;

  /** Query active contracts by template */
  getActiveContracts(template: string, party?: string): Promise<unknown[]>;

  /** Subscribe to ledger events */
  subscribe(template: string, callback: (event: unknown) => void): () => void;
}

export interface ICommercialAgreementService {
  /** Create offer for subscriber */
  createOffer(args: {
    operator: string;
    subscriber: string;
    feeAmountSPL: bigint;
    billingPeriodDays: number;
    initialDepositSPL: bigint;
  }): Promise<{ contractId: string; offerId: string }>;

  /** Accept offer with topup (subscriber side) */
  acceptOfferWithTopup(args: {
    offerContractId: string;
    subscriber: string;
    topupAmountSPL: bigint;
  }): Promise<{ agreementId: string; topupTxHash: string }>;

  /** Bill subscriber (operator side) */
  billSubscriber(args: {
    agreementContractId: string;
    feeAmountSPL: bigint;
  }): Promise<{ invoiceId: string; invoiceContractId: string }>;

  /** Settle invoice */
  settleInvoice(invoiceContractId: string): Promise<{ settlementId: string }>;

  /** Get active agreements for operator */
  getActiveAgreements(operator: string): Promise<CommercialAgreement[]>;

  /** Get pending invoices for subscriber */
  getPendingInvoices(subscriber: string): Promise<CommercialAgreementInvoice[]>;
}

export interface IWalletService {
  getWalletInfo(party: string): Promise<WalletInfo>;
  getBalanceSPL(party: string): Promise<bigint>;
  topup(args: { subscriber: string; amountSPL: bigint }): Promise<{ txHash: string }>;
}
