import { describe, it, expect } from 'vitest';
import { z } from 'zod';

// Test domain validation schemas (these mirror the Zod schemas in billing routes)
const topupBodySchema = z.object({
  amountSPL: z.number().positive(),
});

const createPlanSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  monthlyFeeSpl: z.number().positive(),
  minimumDepositSpl: z.number().min(0).optional(),
  billingPeriodDays: z.number().int().positive().optional(),
  gracePeriodDays: z.number().int().min(0).optional(),
  maxRetryAttempts: z.number().int().min(1).max(10).optional(),
});

describe('topupBodySchema', () => {
  it('accepts positive amount', () => {
    const result = topupBodySchema.safeParse({ amountSPL: 50 });
    expect(result.success).toBe(true);
  });

  it('rejects zero', () => {
    const result = topupBodySchema.safeParse({ amountSPL: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects negative', () => {
    const result = topupBodySchema.safeParse({ amountSPL: -10 });
    expect(result.success).toBe(false);
  });
});

describe('createPlanSchema', () => {
  it('accepts valid plan input', () => {
    const result = createPlanSchema.safeParse({
      name: 'Pro Plan',
      slug: 'pro-plan',
      monthlyFeeSpl: 25,
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid slug (uppercase)', () => {
    const result = createPlanSchema.safeParse({
      name: 'Pro',
      slug: 'Pro-Plan',
      monthlyFeeSpl: 25,
    });
    expect(result.success).toBe(false);
  });

  it('rejects slug with spaces', () => {
    const result = createPlanSchema.safeParse({
      name: 'Pro',
      slug: 'pro plan',
      monthlyFeeSpl: 25,
    });
    expect(result.success).toBe(false);
  });

  it('accepts all optional fields', () => {
    const result = createPlanSchema.safeParse({
      name: 'Enterprise',
      slug: 'enterprise',
      monthlyFeeSpl: 100,
      minimumDepositSpl: 500,
      billingPeriodDays: 30,
      gracePeriodDays: 14,
      maxRetryAttempts: 5,
    });
    expect(result.success).toBe(true);
  });

  it('rejects maxRetryAttempts > 10', () => {
    const result = createPlanSchema.safeParse({
      name: 'Test',
      slug: 'test',
      monthlyFeeSpl: 10,
      maxRetryAttempts: 15,
    });
    expect(result.success).toBe(false);
  });
});
