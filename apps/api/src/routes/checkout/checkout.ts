import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@canton/db';
import { z } from 'zod';
import {
  webhookSubscriptionCreated,
  webhookCheckoutVisited,
} from '../../services/webhook';

const slugParamsSchema = z.object({
  slug: z.string().min(1).max(100),
});

const subscribeBodySchema = z.object({
  subscriberPartyId: z.string().min(1),
  subscriberEmail: z.string().email().optional(),
  topupAmountSpl: z.number().positive(),
  idempotencyKey: z.string().optional(),
});

export async function checkoutRoutes(app: FastifyInstance) {
  // ============================================
  // GET CHECKOUT LINK BY SLUG (PUBLIC)
  // ============================================
  app.get<{ Params: z.infer<typeof slugParamsSchema> }>(
    '/:slug',
    async (req, reply) => {
      const { slug } = req.params;

      const link = await prisma.checkoutLink.findUnique({
        where: { slug },
        include: {
          plan: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              monthlyFeeSpl: true,
              minimumDepositSpl: true,
              billingPeriodDays: true,
              gracePeriodDays: true,
              maxRetryAttempts: true,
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
        },
      });

      if (!link || !link.isActive) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Checkout link not found or inactive' },
          timestamp: new Date().toISOString(),
        });
      }

      // Check if plan is active
      if (link.plan.status !== 'ACTIVE') {
        return reply.status(400).send({
          success: false,
          error: { code: 'PLAN_INACTIVE', message: 'This plan is not currently available' },
          timestamp: new Date().toISOString(),
        });
      }

      // Dispatch webhook for checkout visit (async)
      webhookCheckoutVisited(link.merchantId, slug).catch((err) => app.log.error({ err }, 'Webhook delivery failed'));

      return reply.send({
        success: true,
        data: {
          id: link.id,
          slug: link.slug,
          description: link.description,
          isActive: link.isActive,
          customDepositSpl: link.customDepositSpl ? Number(link.customDepositSpl) : null,
          plan: {
            id: link.plan.id,
            name: link.plan.name,
            slug: link.plan.slug,
            description: link.plan.description,
            monthlyFeeSpl: Number(link.plan.monthlyFeeSpl),
            minimumDepositSpl: Number(link.plan.minimumDepositSpl),
            billingPeriodDays: link.plan.billingPeriodDays,
            gracePeriodDays: link.plan.gracePeriodDays,
            maxRetryAttempts: link.plan.maxRetryAttempts,
            status: link.plan.status,
          },
          merchant: {
            id: link.merchant.id,
            name: link.merchant.name,
            operatorPartyId: link.merchant.partyId,
          },
          suggestedDepositSpl: link.customDepositSpl
            ? Number(link.customDepositSpl)
            : Math.max(Number(link.plan.minimumDepositSpl), Number(link.plan.monthlyFeeSpl) * 3),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // ============================================
  // SUBSCRIBE (CREATE AGREEMENT)
  // ============================================
  app.post<{ Params: z.infer<typeof slugParamsSchema>; Body: z.infer<typeof subscribeBodySchema> }>(
    '/:slug/subscribe',
    async (req, reply) => {
      const { slug } = req.params;
      const { subscriberPartyId, subscriberEmail, topupAmountSpl } = subscribeBodySchema.parse(req.body);

      // Get checkout link with plan
      const link = await prisma.checkoutLink.findUnique({
        where: { slug },
        include: { plan: true },
      });

      if (!link || !link.isActive) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Checkout link not found' },
          timestamp: new Date().toISOString(),
        });
      }

      const idempotencyKey = `sub_${req.body.idempotencyKey ?? `${slug}_${subscriberPartyId}_${Date.now()}`}`;

      // Find or create subscriber by partyId
      let subscriber = await prisma.subscriber.findUnique({
        where: { partyId: subscriberPartyId },
      });

      if (!subscriber) {
        subscriber = await prisma.subscriber.create({
          data: {
            partyId: subscriberPartyId,
            email: subscriberEmail,
            status: 'ACTIVE',
            loopUserId: subscriberPartyId,
            idempotencyKey: `sub_new_${subscriberPartyId}_${Date.now()}`,
          },
        });

        await prisma.auditLog.create({
          data: {
            merchantId: link.merchantId,
            action: 'SUBSCRIPTION_CREATED',
            entityType: 'Subscriber',
            entityId: subscriber.id,
            idempotencyKey: `audit_sub_create_${subscriber.id}`,
          },
        });
      }

      // Check for existing agreement (prevent duplicate subscriptions)
      const existingAgreement = await prisma.subscriptionAgreement.findFirst({
        where: {
          subscriberId: subscriber.id,
          planId: link.planId,
          status: { in: ['ACTIVE', 'PENDING', 'GRACE_PERIOD'] },
        },
      });

      if (existingAgreement) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'ALREADY_SUBSCRIBED',
            message: 'You already have an active subscription to this plan',
            subscriptionId: existingAgreement.id,
          },
          timestamp: new Date().toISOString(),
        });
      }

      // Create subscription agreement (pending ledger confirmation)
      const agreement = await prisma.subscriptionAgreement.create({
        data: {
          merchantId: link.merchantId,
          subscriberId: subscriber.id,
          planId: link.planId,
          checkoutLinkId: link.id,
          status: 'PENDING',
          balanceSpl: topupAmountSpl,
          startedAt: new Date(),
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + link.plan.billingPeriodDays * 24 * 60 * 60 * 1000),
          nextBillingAt: new Date(Date.now() + link.plan.billingPeriodDays * 24 * 60 * 60 * 1000),
          idempotencyKey,
        },
        include: {
          plan: { select: { id: true, name: true, monthlyFeeSpl: true } },
        },
      });

      // Increment checkout link counts
      await prisma.checkoutLink.update({
        where: { id: link.id },
        data: {
          visitCount: { increment: 1 },
          subscriptionCount: { increment: 1 },
        },
      });

      // Create audit log
      await prisma.auditLog.create({
        data: {
          merchantId: link.merchantId,
          action: 'SUBSCRIPTION_CREATED',
          entityType: 'SubscriptionAgreement',
          entityId: agreement.id,
          metadata: {
            subscriberPartyId,
            planId: link.planId,
            topupAmountSpl,
            checkoutSlug: slug,
          },
          idempotencyKey: `audit_agree_create_${agreement.id}`,
        },
      });

      // Dispatch webhook (async, don't block response)
      webhookSubscriptionCreated(link.merchantId, {
        id: agreement.id,
        subscriberPartyId,
        planName: agreement.plan.name,
        checkoutSlug: slug,
      }).catch((err) => app.log.error({ err }, 'Webhook delivery failed'));

      return reply.status(201).send({
        success: true,
        data: {
          subscriptionId: agreement.id,
          status: agreement.status,
          plan: {
            id: agreement.plan.id,
            name: agreement.plan.name,
            monthlyFeeSpl: Number(agreement.plan.monthlyFeeSpl),
          },
          topupAmountSpl,
          nextBillingAt: agreement.nextBillingAt,
        },
        timestamp: new Date().toISOString(),
      });
    }
  );
}
