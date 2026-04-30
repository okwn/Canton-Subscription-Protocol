// Ledger-specific types (not in Prisma/schema)
export interface LedgerTransaction {
  txId: string;
  contractId: string;
  templateName: string;
  choice: string;
  arguments: Record<string, unknown>;
  status: 'submitted' | 'committed' | 'failed';
  submittedAt: string;
  committedAt?: string;
}

export interface CantonParty {
  partyId: string;
  displayName: string;
  isActive: boolean;
}

export interface CommercialAgreementState {
  contractId: string;
  offerId: string;
  operator: string;
  subscriber: string;
  feeAmount: number;
  billingPeriodDays: number;
  status: 'offer' | 'active' | 'paused' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface TopupRequest {
  subscriberId: string;
  amountSPL: number;
  reference?: string;
}

export interface BillingRequest {
  subscriptionId: string;
  amountSPL: number;
  invoiceId: string;
}
