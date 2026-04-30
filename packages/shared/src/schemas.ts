import { z } from 'zod';
import { APP_NAME } from './constants';

// ============================================
// COMMON ENUMS (match Prisma)
// ============================================

export const ledgerNetworkSchema = z.enum(['DEVNET', 'TESTNET', 'MAINNET']);
export type LedgerNetwork = z.infer<typeof ledgerNetworkSchema>;

// ============================================
// MERCHANT
// ============================================

export const merchantStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']);
export type MerchantStatus = z.infer<typeof merchantStatusSchema>;

export const createMerchantSchema = z.object({
  name: z.string().min(1).max(255),
  partyId: z.string().min(1).max(255),
  email: z.string().email(),
  walletId: z.string().optional(),
});

export const updateMerchantSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  email: z.string().email().optional(),
  status: merchantStatusSchema.optional(),
});

export const merchantSchema = z.object({
  id: z.string(),
  name: z.string(),
  partyId: z.string(),
  email: z.string(),
  status: merchantStatusSchema,
  walletId: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Merchant = z.infer<typeof merchantSchema>;
export type CreateMerchant = z.infer<typeof createMerchantSchema>;
export type UpdateMerchant = z.infer<typeof updateMerchantSchema>;

// ============================================
// MERCHANT WALLET
// ============================================

export const merchantWalletSchema = z.object({
  id: z.string(),
  merchantId: z.string(),
  contractId: z.string(),
  partyId: z.string(),
  balanceSpl: z.number(),
  ledgerNetwork: ledgerNetworkSchema,
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type MerchantWallet = z.infer<typeof merchantWalletSchema>;

// ============================================
// SUBSCRIPTION PLAN
// ============================================

export const planStatusSchema = z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']);
export type PlanStatus = z.infer<typeof planStatusSchema>;

export const createPlanSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  monthlyFeeSpl: z.number().positive(),
  minimumDepositSpl: z.number().nonnegative().default(0),
  billingPeriodDays: z.number().int().positive().default(30),
  gracePeriodDays: z.number().int().nonnegative().default(7),
  maxRetryAttempts: z.number().int().nonnegative().default(3),
});

export const updatePlanSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  monthlyFeeSpl: z.number().positive().optional(),
  minimumDepositSpl: z.number().nonnegative().optional(),
  billingPeriodDays: z.number().int().positive().optional(),
  gracePeriodDays: z.number().int().nonnegative().optional(),
  maxRetryAttempts: z.number().int().nonnegative().optional(),
  status: planStatusSchema.optional(),
});

export const planSchema = z.object({
  id: z.string(),
  merchantId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  slug: z.string(),
  monthlyFeeSpl: z.number(),
  minimumDepositSpl: z.number(),
  billingPeriodDays: z.number(),
  gracePeriodDays: z.number(),
  maxRetryAttempts: z.number(),
  status: planStatusSchema,
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Plan = z.infer<typeof planSchema>;
export type CreatePlan = z.infer<typeof createPlanSchema>;
export type UpdatePlan = z.infer<typeof updatePlanSchema>;

// ============================================
// CHECKOUT LINK
// ============================================

export const createCheckoutLinkSchema = z.object({
  planId: z.string().uuid(),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  description: z.string().max(255).optional(),
  customDepositSpl: z.number().positive().optional(),
});

export const checkoutLinkSchema = z.object({
  id: z.string(),
  merchantId: z.string(),
  planId: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  customDepositSpl: z.number().nullable(),
  visitCount: z.number(),
  subscriptionCount: z.number(),
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type CheckoutLink = z.infer<typeof checkoutLinkSchema>;
export type CreateCheckoutLink = z.infer<typeof createCheckoutLinkSchema>;

// ============================================
// SUBSCRIBER
// ============================================

export const subscriberStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'CANCELLED']);
export type SubscriberStatus = z.infer<typeof subscriberStatusSchema>;

export const createSubscriberSchema = z.object({
  partyId: z.string().min(1).max(255),
  loopUserId: z.string().optional(),
  email: z.string().email().optional(),
});

export const subscriberSchema = z.object({
  id: z.string(),
  partyId: z.string(),
  loopUserId: z.string().nullable(),
  email: z.string().nullable(),
  status: subscriberStatusSchema,
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Subscriber = z.infer<typeof subscriberSchema>;
export type CreateSubscriber = z.infer<typeof createSubscriberSchema>;

// ============================================
// SUBSCRIBER WALLET
// ============================================

export const subscriberWalletSchema = z.object({
  id: z.string(),
  subscriberId: z.string(),
  contractId: z.string(),
  topupContractId: z.string().nullable(),
  partyId: z.string(),
  balanceSpl: z.number(),
  ledgerNetwork: ledgerNetworkSchema,
  autoTopupEnabled: z.boolean(),
  autoTopupThresholdSpl: z.number().nullable(),
  autoTopupAmountSpl: z.number().nullable(),
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type SubscriberWallet = z.infer<typeof subscriberWalletSchema>;

// ============================================
// SUBSCRIPTION AGREEMENT
// ============================================

export const agreementStatusSchema = z.enum([
  'PENDING',
  'ACTIVE',
  'GRACE_PERIOD',
  'PAUSED',
  'CANCELLED',
  'FAILED',
]);
export type AgreementStatus = z.infer<typeof agreementStatusSchema>;

export const agreementSchema = z.object({
  id: z.string(),
  merchantId: z.string(),
  subscriberId: z.string(),
  planId: z.string(),
  checkoutLinkId: z.string().nullable(),
  ledgerContractId: z.string().nullable(),
  ledgerOfferContractId: z.string().nullable(),
  ledgerPackageName: z.string(),
  ledgerTemplateName: z.string(),
  status: agreementStatusSchema,
  startedAt: z.date().nullable(),
  currentPeriodStart: z.date().nullable(),
  currentPeriodEnd: z.date().nullable(),
  nextBillingAt: z.date().nullable(),
  lastBilledAt: z.date().nullable(),
  balanceSpl: z.number(),
  totalBilledSpl: z.number(),
  cancelledAt: z.date().nullable(),
  cancellationReason: z.string().nullable(),
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Agreement = z.infer<typeof agreementSchema>;

// ============================================
// BILLING CYCLE
// ============================================

export const billingCycleSchema = z.object({
  id: z.string(),
  agreementId: z.string(),
  periodStart: z.date(),
  periodEnd: z.date(),
  scheduledAt: z.date(),
  amountSpl: z.number(),
  attemptCount: z.number(),
  billedAmountSpl: z.number().nullable(),
  isClosed: z.boolean(),
  idempotencyKey: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type BillingCycle = z.infer<typeof billingCycleSchema>;

// ============================================
// BILLING ATTEMPT
// ============================================

export const billingAttemptStatusSchema = z.enum([
  'PENDING',
  'SUBMITTED',
  'SETTLED',
  'FAILED',
  'INSUFFICIENT_BALANCE',
]);
export type BillingAttemptStatus = z.infer<typeof billingAttemptStatusSchema>;

export const billingAttemptSchema = z.object({
  id: z.string(),
  cycleId: z.string(),
  attemptNumber: z.number(),
  status: billingAttemptStatusSchema,
  amountSpl: z.number(),
  ledgerInvoiceContractId: z.string().nullable(),
  ledgerSettlementContractId: z.string().nullable(),
  ledgerTxHash: z.string().nullable(),
  errorMessage: z.string().nullable(),
  processedAt: z.date().nullable(),
  idempotencyKey: z.string(),
  createdAt: z.date(),
});

export type BillingAttempt = z.infer<typeof billingAttemptSchema>;

// ============================================
// LEDGER EVENTS
// ============================================

export const ledgerEventTypeSchema = z.enum([
  'CONTRACT_CREATED',
  'CONTRACT_EXERCISED',
  'CONTRACT_ARCHIVED',
  'TRANSACTION_SUBMITTED',
  'TRANSACTION_COMMITTED',
]);
export type LedgerEventType = z.infer<typeof ledgerEventTypeSchema>;

export const ledgerEventSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  txHash: z.string(),
  contractId: z.string().nullable(),
  templateName: z.string(),
  packageName: z.string(),
  eventType: ledgerEventTypeSchema,
  partyId: z.string(),
  isProcessed: z.boolean(),
  processedAt: z.date().nullable(),
  payload: z.record(z.unknown()),
  idempotencyKey: z.string(),
  createdAt: z.date(),
});

export type LedgerEvent = z.infer<typeof ledgerEventSchema>;

// ============================================
// TOPUP ALERTS
// ============================================

export const topupAlertTypeSchema = z.enum([
  'LOW_BALANCE',
  'GRACE_PERIOD_STARTED',
  'FINAL_WARNING',
]);
export type TopupAlertType = z.infer<typeof topupAlertTypeSchema>;

export const topupAlertSchema = z.object({
  id: z.string(),
  subscriberId: z.string(),
  type: topupAlertTypeSchema,
  balanceSpl: z.number(),
  thresholdSpl: z.number(),
  isAcknowledged: z.boolean(),
  acknowledgedAt: z.date().nullable(),
  channel: z.string().nullable(),
  idempotencyKey: z.string(),
  createdAt: z.date(),
});

export type TopupAlert = z.infer<typeof topupAlertSchema>;

// ============================================
// AUDIT LOG
// ============================================

export const auditActionSchema = z.enum([
  'PLAN_CREATED',
  'PLAN_UPDATED',
  'PLAN_ARCHIVED',
  'CHECKOUT_LINK_CREATED',
  'CHECKOUT_LINK_UPDATED',
  'SUBSCRIPTION_CREATED',
  'SUBSCRIPTION_CANCELLED',
  'BILLING_TRIGGERED',
  'TOPUP_RECEIVED',
  'WEBHOOK_CONFIGURED',
  'MERCHANT_PROFILE_UPDATED',
]);
export type AuditAction = z.infer<typeof auditActionSchema>;

export const auditLogSchema = z.object({
  id: z.string(),
  merchantId: z.string(),
  action: auditActionSchema,
  entityType: z.string(),
  entityId: z.string().nullable(),
  ipAddress: z.string().nullable(),
  requestId: z.string().nullable(),
  metadata: z.record(z.unknown()).nullable(),
  idempotencyKey: z.string().nullable(),
  createdAt: z.date(),
});

export type AuditLog = z.infer<typeof auditLogSchema>;

// ============================================
// API RESPONSE SCHEMAS
// ============================================

export const apiResponseSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    success: z.boolean(),
    data: data.optional(),
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        details: z.unknown().optional(),
      })
      .optional(),
    timestamp: z.string(),
  });

export const paginatedResponseSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    success: z.literal(true),
    data: z.array(data),
    pagination: z.object({
      page: z.number(),
      pageSize: z.number(),
      total: z.number(),
      totalPages: z.number(),
    }),
    timestamp: z.string(),
  });

export type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: string;
};

export type PaginatedResponse<T> = {
  success: true;
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  timestamp: string;
};
