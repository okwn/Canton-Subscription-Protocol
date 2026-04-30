/**
 * Transfer Preapproval — Command Builders
 *
 * For operator-initiated pull payments (V2 feature, not in MVP scope).
 */

import { SPLICE_WALLET } from '../config/config';

export const TRANSFER_PREAPPROVAL_TEMPLATE = {
  packageId: SPLICE_WALLET.packageName,
  templateName: SPLICE_WALLET.templates.TransferPreapproval,
};

export interface CreateTransferPreapprovalArgs {
  from: string;
  to: string;
  maxAmountSPL: string;
  expiresAt?: string;
}

export function buildCreateTransferPreapprovalCommand(args: CreateTransferPreapprovalArgs) {
  return {
    template: TRANSFER_PREAPPROVAL_TEMPLATE,
    choice: 'Create',
    arguments: {
      from: args.from,
      to: args.to,
      maxAmount: args.maxAmountSPL,
      expiresAt: args.expiresAt,
    },
    idempotencyKey: `preapproval_${args.from}_${args.to}_${Date.now()}`,
  };
}

export interface PullFundsArgs {
  amountSPL: string;
}

export function buildPullFundsCommand(contractId: string, args: PullFundsArgs) {
  return {
    template: TRANSFER_PREAPPROVAL_TEMPLATE,
    choice: 'PullFunds',
    arguments: { amount: args.amountSPL },
    idempotencyKey: `pull_${contractId}_${Date.now()}`,
  };
}
