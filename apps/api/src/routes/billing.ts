import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma, Prisma } from '@canton/db';
import { z } from 'zod';

type Decimal = Prisma.Decimal;

const paramsSchema = z.object({
  subscriptionId: z.string().uuid(),
});

const subscriptionQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

const topupBodySchema = z.object({
  amountSPL: z.number().positive(),
});

export async function billingRoutes(app: FastifyInstance) {
  const MERCHANT_ID = 'mch_merchant_001';

  type CycleWithIncludes = Prisma.BillingCycleGetPayload<{ include: { agreement: { include: { subscriber: true; plan: true } }; attempts: true } }>;

  // List all billing events for merchant's subscribers
  app.get('/', async (req: FastifyRequest<{ Querystring: z.infer<typeof subscriptionQuerySchema> }>, reply: FastifyReply) => {
    const { page, pageSize } = req.query;
    const skip = (page - 1) * pageSize;

    const agreements = await prisma.subscriptionAgreement.findMany({
      where: { merchantId: MERCHANT_ID },
      select: { id: true },
    });

    const agreementIds = agreements.map((a) => a.id);

    if (agreementIds.length === 0) {
      return reply.send({
        success: true,
        data: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
        timestamp: new Date().toISOString(),
      });
    }

    const [cycles, total] = await Promise.all([
      prisma.billingCycle.findMany({
        where: { agreementId: { in: agreementIds } },
        skip,
        take: pageSize,
        orderBy: { scheduledAt: 'desc' },
        include: {
          agreement: {
            include: {
              subscriber: { select: { partyId: true, email: true } },
              plan: { select: { name: true, slug: true, monthlyFeeSpl: true } },
            },
          },
          attempts: {
            orderBy: { attemptNumber: 'desc' },
          },
        },
      }),
      prisma.billingCycle.count({
        where: { agreementId: { in: agreementIds } },
      }),
    ]);

    return reply.send({
      success: true,
      data: cycles.map((cycle) => ({
        id: cycle.id,
        periodStart: cycle.periodStart,
        periodEnd: cycle.periodEnd,
        scheduledAt: cycle.scheduledAt,
        amountSpl: Number(cycle.amountSpl),
        attemptCount: cycle.attemptCount,
        billedAmountSpl: cycle.billedAmountSpl ? Number(cycle.billedAmountSpl) : null,
        isClosed: cycle.isClosed,
        subscriber: {
          partyId: cycle.agreement.subscriber.partyId,
          email: cycle.agreement.subscriber.email,
        },
        plan: {
          name: cycle.agreement.plan.name,
          slug: cycle.agreement.plan.slug,
          monthlyFeeSpl: Number(cycle.agreement.plan.monthlyFeeSpl),
        },
        attempts: cycle.attempts.map((a) => ({
          id: a.id,
          attemptNumber: a.attemptNumber,
          status: a.status,
          amountSpl: Number(a.amountSpl),
          ledgerInvoiceContractId: a.ledgerInvoiceContractId,
          ledgerTxHash: a.ledgerTxHash,
          errorMessage: a.errorMessage,
          processedAt: a.processedAt,
        })),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Get billing events for specific subscription
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/subscription/:subscriptionId',
    async (req, reply) => {
      const { subscriptionId } = req.params;
      const { page = 1, pageSize = 20 } = req.query as { page?: number; pageSize?: number };
      const skip = (page - 1) * pageSize;

      const agreement = await prisma.subscriptionAgreement.findUnique({
        where: { id: subscriptionId },
        include: {
          subscriber: { select: { partyId: true, email: true } },
          plan: { select: { name: true, slug: true } },
        },
      });

      if (!agreement) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Subscription not found' },
          timestamp: new Date().toISOString(),
        });
      }

      const [cycles, total] = await Promise.all([
        prisma.billingCycle.findMany({
          where: { agreementId: subscriptionId },
          skip,
          take: pageSize,
          orderBy: { scheduledAt: 'desc' },
          include: {
            attempts: {
              orderBy: { attemptNumber: 'desc' },
            },
          },
        }),
        prisma.billingCycle.count({
          where: { agreementId: subscriptionId },
        }),
      ]);

      return reply.send({
        success: true,
        data: {
          subscription: {
            id: agreement.id,
            status: agreement.status,
            balanceSpl: Number(agreement.balanceSpl),
            subscriber: agreement.subscriber,
            plan: agreement.plan,
          },
          cycles: cycles.map((cycle: Prisma.BillingCycleGetPayload<{ include: { attempts: true } }>) => ({
            id: cycle.id,
            periodStart: cycle.periodStart,
            periodEnd: cycle.periodEnd,
            scheduledAt: cycle.scheduledAt,
            amountSpl: Number(cycle.amountSpl),
            attemptCount: cycle.attemptCount,
            billedAmountSpl: cycle.billedAmountSpl ? Number(cycle.billedAmountSpl) : null,
            isClosed: cycle.isClosed,
            attempts: cycle.attempts.map((a) => ({
              id: a.id,
              attemptNumber: a.attemptNumber,
              status: a.status,
              amountSpl: Number(a.amountSpl),
              ledgerInvoiceContractId: a.ledgerInvoiceContractId,
              ledgerSettlementContractId: a.ledgerSettlementContractId,
              ledgerTxHash: a.ledgerTxHash,
              errorMessage: a.errorMessage,
              processedAt: a.processedAt,
            })),
          })),
        },
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Trigger billing (for testing/admin)
  app.post<{ Params: z.infer<typeof paramsSchema> }>(
    '/subscription/:subscriptionId/bill',
    async (req, reply) => {
      const { subscriptionId } = req.params;

      const agreement = await prisma.subscriptionAgreement.findUnique({
        where: { id: subscriptionId },
        include: {
          plan: true,
          subscriber: { include: { wallet: true } },
        },
      });

      if (!agreement) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Subscription not found' },
          timestamp: new Date().toISOString(),
        });
      }

      if (agreement.status !== 'ACTIVE') {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'NOT_ACTIVE',
            message: `Cannot bill a subscription with status ${agreement.status}`,
          },
          timestamp: new Date().toISOString(),
        });
      }

      // Create billing attempt - actual ledger call would happen here
      const idempotencyKey = `bill_${subscriptionId}_${Date.now()}`;

      // Check for existing pending cycle
      const existingCycle = await prisma.billingCycle.findFirst({
        where: {
          agreementId: subscriptionId,
          isClosed: false,
        },
        include: {
          attempts: true,
        },
      });

      if (existingCycle) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'CYCLE_EXISTS',
            message: `A billing cycle is already in progress (${existingCycle.id}). Complete or close it first.`,
          },
          timestamp: new Date().toISOString(),
        });
      }

      const cycle = await prisma.billingCycle.create({
        data: {
          agreementId: subscriptionId,
          periodStart: agreement.currentPeriodStart ?? new Date(),
          periodEnd: agreement.currentPeriodEnd ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          scheduledAt: new Date(),
          amountSpl: agreement.plan.monthlyFeeSpl,
          idempotencyKey,
        },
      });

      const attempt = await prisma.billingAttempt.create({
        data: {
          cycleId: cycle.id,
          attemptNumber: 1,
          status: 'PENDING',
          amountSpl: agreement.plan.monthlyFeeSpl,
          idempotencyKey: `att_${cycle.id}_1`,
        },
      });

      // Audit log
      await prisma.auditLog.create({
        data: {
          merchantId: MERCHANT_ID,
          action: 'BILLING_TRIGGERED',
          entityType: 'BillingAttempt',
          entityId: attempt.id,
          metadata: { subscriptionId, cycleId: cycle.id },
          idempotencyKey: `audit_bill_${attempt.id}`,
          requestId: req.id,
        },
      });

      return reply.status(201).send({
        success: true,
        data: {
          cycleId: cycle.id,
          attemptId: attempt.id,
          amountSpl: Number(attempt.amountSpl),
          status: attempt.status,
          message: 'Billing attempt created. Worker will process settlement.',
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Manual topup
  app.post<{ Params: z.infer<typeof paramsSchema>; Body: z.infer<typeof topupBodySchema> }>(
    '/subscription/:subscriptionId/topup',
    async (req, reply) => {
      const { subscriptionId } = req.params;
      const { amountSPL } = req.body;

      const agreement = await prisma.subscriptionAgreement.findUnique({
        where: { id: subscriptionId },
        include: {
          subscriber: { include: { wallet: true } },
          plan: true,
        },
      });

      if (!agreement) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Subscription not found' },
          timestamp: new Date().toISOString(),
        });
      }

      if (!agreement.subscriber.wallet) {
        return reply.status(400).send({
          success: false,
          error: { code: 'NO_WALLET', message: 'Subscriber has no wallet' },
          timestamp: new Date().toISOString(),
        });
      }

      // Update wallet balance
      const newBalance = Number(agreement.subscriber.wallet.balanceSpl) + amountSPL;

      await prisma.subscriberWallet.update({
        where: { id: agreement.subscriber.wallet.id },
        data: { balanceSpl: newBalance },
      });

      // Update agreement cached balance
      await prisma.subscriptionAgreement.update({
        where: { id: subscriptionId },
        data: { balanceSpl: newBalance },
      });

      // Audit log
      await prisma.auditLog.create({
        data: {
          merchantId: MERCHANT_ID,
          action: 'TOPUP_RECEIVED',
          entityType: 'SubscriptionAgreement',
          entityId: subscriptionId,
          metadata: { amountSPL, newBalance },
          idempotencyKey: `audit_topup_${subscriptionId}_${Date.now()}`,
          requestId: req.id,
        },
      });

      return reply.send({
        success: true,
        data: {
          subscriptionId,
          amountSPL,
          previousBalanceSPL: Number(agreement.subscriber.wallet.balanceSpl),
          newBalanceSPL: newBalance,
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Get pending invoices
  app.get('/invoices/pending', async (req, reply) => {
    const { page = 1, pageSize = 20 } = req.query as { page?: number; pageSize?: number };
    const skip = (page - 1) * pageSize;

    const agreements = await prisma.subscriptionAgreement.findMany({
      where: { merchantId: MERCHANT_ID, status: { in: ['ACTIVE', 'GRACE_PERIOD'] } },
      select: { id: true },
    });

    const agreementIds = agreements.map((a) => a.id);

    if (agreementIds.length === 0) {
      return reply.send({
        success: true,
        data: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
        timestamp: new Date().toISOString(),
      });
    }

    const [cycles, total] = await Promise.all([
      prisma.billingCycle.findMany({
        where: {
          agreementId: { in: agreementIds },
          isClosed: false,
        },
        skip,
        take: pageSize,
        orderBy: { scheduledAt: 'asc' },
        include: {
          agreement: {
            include: {
              subscriber: { select: { partyId: true, email: true } },
              plan: { select: { name: true, slug: true } },
            },
          },
          attempts: {
            orderBy: { attemptNumber: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.billingCycle.count({
        where: {
          agreementId: { in: agreementIds },
          isClosed: false,
        },
      }),
    ]);

    return reply.send({
      success: true,
      data: cycles.map((cycle) => ({
        id: cycle.id,
        scheduledAt: cycle.scheduledAt,
        amountSpl: Number(cycle.amountSpl),
        attemptCount: cycle.attemptCount,
        lastAttempt: cycle.attempts[0]
          ? {
              status: cycle.attempts[0].status,
              errorMessage: cycle.attempts[0].errorMessage,
            }
          : null,
        subscriber: {
          partyId: cycle.agreement.subscriber.partyId,
          email: cycle.agreement.subscriber.email,
        },
        plan: cycle.agreement.plan,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // GET /api/billing/cycles/:cycleId — billing cycle detail with ledger verification
  app.get<{ Params: { cycleId: string } }>(
    '/cycles/:cycleId',
    async (req, reply) => {
      const { cycleId } = req.params;

      const cycle = await prisma.billingCycle.findUnique({
        where: { id: cycleId },
        include: {
          agreement: {
            include: {
              subscriber: { select: { partyId: true, email: true } },
              plan: { select: { name: true, slug: true, monthlyFeeSpl: true } },
            },
          },
          attempts: { orderBy: { attemptNumber: 'asc' } },
        },
      });

      if (!cycle) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Billing cycle not found' },
          timestamp: new Date().toISOString(),
        });
      }

      return reply.send({
        success: true,
        data: {
          cycle: {
            id: cycle.id,
            periodStart: cycle.periodStart,
            periodEnd: cycle.periodEnd,
            scheduledAt: cycle.scheduledAt,
            amountSpl: Number(cycle.amountSpl),
            billedAmountSpl: cycle.billedAmountSpl ? Number(cycle.billedAmountSpl) : null,
            isClosed: cycle.isClosed,
            idempotencyKey: cycle.idempotencyKey,
            subscriber: cycle.agreement.subscriber,
            plan: cycle.agreement.plan,
          },
          attempts: cycle.attempts.map((a) => ({
            id: a.id,
            attemptNumber: a.attemptNumber,
            status: a.status,
            amountSpl: Number(a.amountSpl),
            idempotencyKey: a.idempotencyKey,
            ledgerInvoiceContractId: a.ledgerInvoiceContractId,
            ledgerSettlementContractId: a.ledgerSettlementContractId,
            ledgerTxHash: a.ledgerTxHash,
            errorMessage: a.errorMessage,
            processedAt: a.processedAt,
            createdAt: a.createdAt,
            // Source attribution for UI clarity
            _meta: {
              ledgerTxHash: a.ledgerTxHash
                ? { source: 'local_db', value: a.ledgerTxHash }
                : null,
              ledgerInvoiceContractId: a.ledgerInvoiceContractId
                ? { source: 'local_db', value: a.ledgerInvoiceContractId }
                : null,
              explorerVerified: a.status === 'SETTLED' && !!a.ledgerTxHash,
              pendingLedgerSync: (a.status === 'SUBMITTED' || a.status === 'PENDING') && !a.ledgerTxHash,
            },
          })),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );
}
