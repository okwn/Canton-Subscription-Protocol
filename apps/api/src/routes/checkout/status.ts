import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@canton/db';
import { z } from 'zod';

const paramsSchema = z.object({
  subscriptionId: z.string().uuid(),
});

export async function checkoutStatusRoutes(app: FastifyInstance) {
  // ============================================
  // GET SUBSCRIPTION STATUS (PUBLIC)
  // ============================================
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/status/:subscriptionId',
    async (req, reply) => {
      const { subscriptionId } = req.params;

      const agreement = await prisma.subscriptionAgreement.findUnique({
        where: { id: subscriptionId },
        include: {
          plan: {
            select: {
              id: true,
              name: true,
              slug: true,
              monthlyFeeSpl: true,
              minimumDepositSpl: true,
              billingPeriodDays: true,
              gracePeriodDays: true,
            },
          },
          subscriber: {
            select: {
              id: true,
              partyId: true,
              email: true,
              status: true,
            },
          },
          merchant: {
            select: {
              id: true,
              name: true,
              partyId: true,
            },
          },
          billingCycles: {
            orderBy: { scheduledAt: 'desc' },
            take: 5,
            include: {
              attempts: {
                orderBy: { attemptNumber: 'desc' },
              },
            },
          },
          checkoutLink: {
            select: {
              slug: true,
            },
          },
        },
      });

      if (!agreement) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Subscription not found' },
          timestamp: new Date().toISOString(),
        });
      }

      // Determine subscription state for UI
      let state: 'pending' | 'active' | 'low_deposit' | 'payment_failed' | 'revoked' | 'grace_period' = 'pending';
      if (agreement.status === 'ACTIVE') {
        const monthlyFee = Number(agreement.plan.monthlyFeeSpl);
        const balance = Number(agreement.balanceSpl);
        if (balance < monthlyFee) {
          state = 'low_deposit';
        } else {
          state = 'active';
        }
      } else if (agreement.status === 'CANCELLED') {
        state = 'revoked';
      } else if (agreement.status === 'GRACE_PERIOD') {
        state = 'grace_period';
      } else if (agreement.status === 'FAILED') {
        state = 'payment_failed';
      }

      // Get recent ledger events for this subscription
      const ledgerEvents = await prisma.ledgerEvent.findMany({
        where: {
          partyId: agreement.subscriber.partyId,
          templateName: { in: ['CommercialAgreement', 'CommercialAgreementOffer', 'CommercialAgreement_BillBaseFee', 'CommercialAgreementSettlement'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      // Get latest billing attempt
      const latestAttempt = agreement.billingCycles[0]?.attempts[0];

      return reply.send({
        success: true,
        data: {
          subscriptionId: agreement.id,
          status: agreement.status,
          state,
          plan: {
            id: agreement.plan.id,
            name: agreement.plan.name,
            monthlyFeeSpl: Number(agreement.plan.monthlyFeeSpl),
            minimumDepositSpl: Number(agreement.plan.minimumDepositSpl),
            billingPeriodDays: agreement.plan.billingPeriodDays,
          },
          subscriber: {
            partyId: agreement.subscriber.partyId,
            email: agreement.subscriber.email,
          },
          merchant: {
            name: agreement.merchant.name,
            operatorPartyId: agreement.merchant.partyId,
          },
          checkoutSlug: agreement.checkoutLink?.slug,
          balanceSpl: Number(agreement.balanceSpl),
          totalBilledSpl: Number(agreement.totalBilledSpl),
          startedAt: agreement.startedAt,
          nextBillingAt: agreement.nextBillingAt,
          currentPeriodEnd: agreement.currentPeriodEnd,
          ledgerContractId: agreement.ledgerContractId,
          ledgerEvents: ledgerEvents.map((e) => ({
            id: e.id,
            templateName: e.templateName,
            txHash: e.txHash,
            status: e.isProcessed ? 'processed' : 'pending',
            createdAt: e.createdAt,
          })),
          latestBillingAttempt: latestAttempt
            ? {
                id: latestAttempt.id,
                status: latestAttempt.status,
                amountSpl: Number(latestAttempt.amountSpl),
                errorMessage: latestAttempt.errorMessage,
                processedAt: latestAttempt.processedAt,
              }
            : null,
          billingCycles: agreement.billingCycles.map((cycle) => ({
            id: cycle.id,
            periodStart: cycle.periodStart,
            periodEnd: cycle.periodEnd,
            scheduledAt: cycle.scheduledAt,
            amountSpl: Number(cycle.amountSpl),
            isClosed: cycle.isClosed,
            attempts: cycle.attempts.map((a) => ({
              id: a.id,
              status: a.status,
              amountSpl: Number(a.amountSpl),
              errorMessage: a.errorMessage,
              processedAt: a.processedAt,
            })),
          })),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // ============================================
  // TRIGGER BILLING (FOR SUBSCRIBER)
  // ============================================
  app.post<{ Params: z.infer<typeof paramsSchema> }>(
    '/status/:subscriptionId/topup',
    async (req, reply) => {
      const { subscriptionId } = req.params;
      const { amountSpl } = z.object({ amountSpl: z.number().positive() }).parse(req.body);

      const agreement = await prisma.subscriptionAgreement.findUnique({
        where: { id: subscriptionId },
        include: {
          subscriber: {
            include: {
              wallet: true,
            },
          },
          merchant: true,
        },
      });

      if (!agreement) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Subscription not found' },
          timestamp: new Date().toISOString(),
        });
      }

      // Update balance
      const newBalance = Number(agreement.balanceSpl) + amountSpl;
      await prisma.subscriptionAgreement.update({
        where: { id: subscriptionId },
        data: { balanceSpl: newBalance },
      });

      // Update wallet if exists
      if (agreement.subscriber.wallet) {
        await prisma.subscriberWallet.update({
          where: { id: agreement.subscriber.wallet.id },
          data: { balanceSpl: newBalance },
        });
      }

      // Audit log
      await prisma.auditLog.create({
        data: {
          merchantId: agreement.merchantId,
          action: 'TOPUP_RECEIVED',
          entityType: 'SubscriptionAgreement',
          entityId: subscriptionId,
          metadata: { amountSpl, newBalance },
          idempotencyKey: `topup_${subscriptionId}_${Date.now()}`,
        },
      });

      return reply.send({
        success: true,
        data: {
          subscriptionId,
          addedAmountSpl: amountSpl,
          newBalanceSpl: newBalance,
        },
        timestamp: new Date().toISOString(),
      });
    }
  );
}
