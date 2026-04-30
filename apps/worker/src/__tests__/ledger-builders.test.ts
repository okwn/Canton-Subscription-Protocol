import { describe, it, expect } from 'vitest';
// Ledger command builders — import from the built package (tests run against tsx)
import { buildBillBaseFeeCommand } from '@canton/ledger';

describe('buildBillBaseFeeCommand', () => {
  it('returns correct template and choice', () => {
    const result = buildBillBaseFeeCommand('cid:agreement:001', {
      invoiceId: 'inv_001',
      feeAmountSPL: '10.00000000',
    });

    expect(result.template).toBeDefined();
    expect(result.choice).toBe('BillBaseFee');
  });

  it('uses invoiceId as idempotencyKey prefix', () => {
    const result = buildBillBaseFeeCommand('cid:agreement:001', {
      invoiceId: 'bill_cycle1_attempt1',
      feeAmountSPL: '10.00000000',
    });

    expect(result.idempotencyKey).toContain('bill_cycle1_attempt1');
  });

  it('includes feeAmount in arguments', () => {
    const result = buildBillBaseFeeCommand('cid:agreement:001', {
      invoiceId: 'inv_001',
      feeAmountSPL: '25.00000000',
    });

    expect(result.arguments).toHaveProperty('invoiceId');
    expect(result.arguments).toHaveProperty('feeAmount');
  });

  it('handles different fee amounts', () => {
    const result = buildBillBaseFeeCommand('cid:agreement:002', {
      invoiceId: 'inv_002',
      feeAmountSPL: '100.12345678',
    });

    expect(result.arguments.feeAmount).toBe('100.12345678');
  });
});
