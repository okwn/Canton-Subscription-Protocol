import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@canton/db';
import { z } from 'zod';

const paramsSchema = z.object({
  subscriberId: z.string().uuid(),
});

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'CANCELLED']).optional(),
});

export async function subscriberRoutes(app: FastifyInstance) {
  const MERCHANT_ID = 'mch_merchant_001';

  // List all subscribers for this merchant's agreements
  app.get('/', async (req: FastifyRequest<{ Querystring: z.infer<typeof querySchema> }>, reply: FastifyReply) => {
    const { page, pageSize, status } = req.query;
    const skip = (page - 1) * pageSize;

    // Get subscriber IDs from merchant's agreements
    const agreementsWhere = {
      merchantId: MERCHANT_ID,
      ...(status && { subscriber: { status: status as 'ACTIVE' | 'SUSPENDED' | 'CANCELLED' } }),
    };

    const agreements = await prisma.subscriptionAgreement.findMany({
      where: agreementsWhere,
      skip,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
      include: {
        subscriber: {
          include: {
            wallet: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            slug: true,
            monthlyFeeSpl: true,
          },
        },
      },
    });

    const total = await prisma.subscriptionAgreement.count({ where: agreementsWhere });

    const subscribers = agreements.map((agr) => ({
      id: agr.subscriber.id,
      partyId: agr.subscriber.partyId,
      email: agr.subscriber.email,
      status: agr.subscriber.status,
      createdAt: agr.subscriber.createdAt,
      agreement: {
        id: agr.id,
        status: agr.status,
        balanceSpl: Number(agr.balanceSpl),
        nextBillingAt: agr.nextBillingAt,
        lastBilledAt: agr.lastBilledAt,
        plan: {
          ...agr.plan,
          monthlyFeeSpl: Number(agr.plan.monthlyFeeSpl),
        },
      },
    }));

    return reply.send({
      success: true,
      data: subscribers,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Get subscriber by ID
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/:subscriberId',
    async (req, reply) => {
      const { subscriberId } = req.params;

      const subscriber = await prisma.subscriber.findUnique({
        where: { id: subscriberId },
        include: {
          wallet: true,
          agreements: {
            where: { merchantId: MERCHANT_ID },
            include: {
              plan: true,
              billingCycles: {
                orderBy: { scheduledAt: 'desc' },
                take: 5,
                include: {
                  attempts: {
                    orderBy: { attemptNumber: 'desc' },
                    take: 3,
                  },
                },
              },
            },
          },
          topupAlerts: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
      });

      if (!subscriber) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Subscriber not found' },
          timestamp: new Date().toISOString(),
        });
      }

      return reply.send({
        success: true,
        data: {
          id: subscriber.id,
          partyId: subscriber.partyId,
          email: subscriber.email,
          status: subscriber.status,
          createdAt: subscriber.createdAt,
          wallet: subscriber.wallet
            ? {
                ...subscriber.wallet,
                balanceSpl: Number(subscriber.wallet.balanceSpl),
                autoTopupThresholdSpl: subscriber.wallet.autoTopupThresholdSpl
                  ? Number(subscriber.wallet.autoTopupThresholdSpl)
                  : null,
                autoTopupAmountSpl: subscriber.wallet.autoTopupAmountSpl
                  ? Number(subscriber.wallet.autoTopupAmountSpl)
                  : null,
              }
            : null,
          agreements: subscriber.agreements.map((agr) => ({
            id: agr.id,
            status: agr.status,
            balanceSpl: Number(agr.balanceSpl),
            totalBilledSpl: Number(agr.totalBilledSpl),
            nextBillingAt: agr.nextBillingAt,
            lastBilledAt: agr.lastBilledAt,
            plan: {
              ...agr.plan,
              monthlyFeeSpl: Number(agr.plan.monthlyFeeSpl),
              minimumDepositSpl: Number(agr.plan.minimumDepositSpl),
            },
            recentCycles: agr.billingCycles.map((cycle) => ({
              id: cycle.id,
              periodStart: cycle.periodStart,
              periodEnd: cycle.periodEnd,
              amountSpl: Number(cycle.amountSpl),
              isClosed: cycle.isClosed,
              attempts: cycle.attempts.map((a) => ({
                id: a.id,
                attemptNumber: a.attemptNumber,
                status: a.status,
                amountSpl: Number(a.amountSpl),
                errorMessage: a.errorMessage,
                processedAt: a.processedAt,
              })),
            })),
          })),
          recentAlerts: subscriber.topupAlerts.map((alert) => ({
            id: alert.id,
            type: alert.type,
            balanceSpl: Number(alert.balanceSpl),
            thresholdSpl: Number(alert.thresholdSpl),
            isAcknowledged: alert.isAcknowledged,
            createdAt: alert.createdAt,
          })),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Get subscriber's subscriptions (agreements)
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/:subscriberId/subscriptions',
    async (req, reply) => {
      const { subscriberId } = req.params;

      const agreements = await prisma.subscriptionAgreement.findMany({
        where: {
          subscriberId,
          merchantId: MERCHANT_ID,
        },
        include: {
          plan: true,
          billingCycles: {
            orderBy: { scheduledAt: 'desc' },
            take: 3,
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return reply.send({
        success: true,
        data: agreements.map((agr) => ({
          id: agr.id,
          status: agr.status,
          balanceSpl: Number(agr.balanceSpl),
          totalBilledSpl: Number(agr.totalBilledSpl),
          startedAt: agr.startedAt,
          currentPeriodStart: agr.currentPeriodStart,
          currentPeriodEnd: agr.currentPeriodEnd,
          nextBillingAt: agr.nextBillingAt,
          lastBilledAt: agr.lastBilledAt,
          plan: {
            ...agr.plan,
            monthlyFeeSpl: Number(agr.plan.monthlyFeeSpl),
            minimumDepositSpl: Number(agr.plan.minimumDepositSpl),
          },
          recentBillingCycles: agr.billingCycles.map((cycle) => ({
            id: cycle.id,
            periodStart: cycle.periodStart,
            periodEnd: cycle.periodEnd,
            amountSpl: Number(cycle.amountSpl),
            attemptCount: cycle.attemptCount,
            isClosed: cycle.isClosed,
          })),
        })),
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Get subscriber's billing history
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/:subscriberId/billing',
    async (req, reply) => {
      const { subscriberId } = req.params;
      const { page = 1, pageSize = 20 } = req.query as { page?: number; pageSize?: number };

      const agreements = await prisma.subscriptionAgreement.findMany({
        where: { subscriberId, merchantId: MERCHANT_ID },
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

      const skip = (page - 1) * pageSize;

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
                plan: { select: { name: true, slug: true } },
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
          agreement: {
            id: cycle.agreement.id,
            subscriber: cycle.agreement.subscriber,
            plan: cycle.agreement.plan,
          },
        })),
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
}
