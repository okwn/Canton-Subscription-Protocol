import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@canton/db';
import {
  createPlanSchema,
  updatePlanSchema,
  planSchema,
  apiResponseSchema,
  paginatedResponseSchema,
} from '@canton/shared';
import { z } from 'zod';

const paramsSchema = z.object({
  planId: z.string().uuid(),
});

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
});

const createBodySchema = createPlanSchema;
const updateBodySchema = updatePlanSchema;

export async function planRoutes(app: FastifyInstance) {
  // List all plans
  app.get('/', async (req: FastifyRequest<{ Querystring: z.infer<typeof querySchema> }>, reply: FastifyReply) => {
    const { page, pageSize, status } = req.query;
    const skip = (page - 1) * pageSize;

    // For demo, use a fixed merchant ID. In production, get from auth
    const merchantId = 'mch_merchant_001';

    const where = {
      merchantId,
      ...(status && { status: status as 'DRAFT' | 'ACTIVE' | 'ARCHIVED' }),
    };

    const [plans, total] = await Promise.all([
      prisma.subscriptionPlan.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.subscriptionPlan.count({ where }),
    ]);

    const response = {
      success: true as const,
      data: plans.map((p) => ({
        ...p,
        monthlyFeeSpl: Number(p.monthlyFeeSpl),
        minimumDepositSpl: Number(p.minimumDepositSpl),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      timestamp: new Date().toISOString(),
    };

    return reply.send(response);
  });

  // Get plan by ID
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/:planId',
    async (req, reply) => {
      const { planId } = req.params;

      const plan = await prisma.subscriptionPlan.findUnique({
        where: { id: planId },
        include: {
          checkoutLinks: {
            select: {
              id: true,
              slug: true,
              isActive: true,
              visitCount: true,
              subscriptionCount: true,
            },
          },
          _count: {
            select: { agreements: true },
          },
        },
      });

      if (!plan) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Plan not found' },
          timestamp: new Date().toISOString(),
        });
      }

      return reply.send({
        success: true,
        data: {
          ...plan,
          monthlyFeeSpl: Number(plan.monthlyFeeSpl),
          minimumDepositSpl: Number(plan.minimumDepositSpl),
          subscriptionCount: plan._count.agreements,
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Create plan
  app.post(
    '/',
    async (req: FastifyRequest<{ Body: z.infer<typeof createBodySchema> }>, reply: FastifyReply) => {
      const body = createPlanSchema.parse(req.body);
      const merchantId = 'mch_merchant_001';

      // Check slug uniqueness
      const existingSlug = await prisma.subscriptionPlan.findUnique({
        where: { slug: body.slug },
      });

      if (existingSlug) {
        return reply.status(400).send({
          success: false,
          error: { code: 'SLUG_EXISTS', message: 'A plan with this slug already exists' },
          timestamp: new Date().toISOString(),
        });
      }

      const idempotencyKey = `pln_idem_${body.slug}_${Date.now()}`;

      const plan = await prisma.subscriptionPlan.create({
        data: {
          id: `pln_${body.slug}_${Date.now()}`,
          merchantId,
          name: body.name,
          description: body.description,
          slug: body.slug,
          monthlyFeeSpl: body.monthlyFeeSpl,
          minimumDepositSpl: body.minimumDepositSpl ?? 0,
          billingPeriodDays: body.billingPeriodDays ?? 30,
          gracePeriodDays: body.gracePeriodDays ?? 7,
          maxRetryAttempts: body.maxRetryAttempts ?? 3,
          status: 'DRAFT',
          idempotencyKey,
        },
      });

      // Create audit log
      await prisma.auditLog.create({
        data: {
          merchantId,
          action: 'PLAN_CREATED',
          entityType: 'SubscriptionPlan',
          entityId: plan.id,
          idempotencyKey: `audit_pln_create_${plan.id}`,
        },
      });

      return reply.status(201).send({
        success: true,
        data: {
          ...plan,
          monthlyFeeSpl: Number(plan.monthlyFeeSpl),
          minimumDepositSpl: Number(plan.minimumDepositSpl),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Update plan
  app.put<{ Params: z.infer<typeof paramsSchema>; Body: z.infer<typeof updateBodySchema> }>(
    '/:planId',
    async (req, reply) => {
      const { planId } = req.params;
      const body = updatePlanSchema.parse(req.body);

      const existing = await prisma.subscriptionPlan.findUnique({
        where: { id: planId },
      });

      if (!existing) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Plan not found' },
          timestamp: new Date().toISOString(),
        });
      }

      const plan = await prisma.subscriptionPlan.update({
        where: { id: planId },
        data: {
          name: body.name,
          description: body.description,
          monthlyFeeSpl: body.monthlyFeeSpl,
          minimumDepositSpl: body.minimumDepositSpl,
          billingPeriodDays: body.billingPeriodDays,
          gracePeriodDays: body.gracePeriodDays,
          maxRetryAttempts: body.maxRetryAttempts,
          status: body.status,
        },
      });

      // Audit log
      await prisma.auditLog.create({
        data: {
          merchantId: existing.merchantId,
          action: 'PLAN_UPDATED',
          entityType: 'SubscriptionPlan',
          entityId: plan.id,
          idempotencyKey: `audit_pln_update_${plan.id}`,
        },
      });

      return reply.send({
        success: true,
        data: {
          ...plan,
          monthlyFeeSpl: Number(plan.monthlyFeeSpl),
          minimumDepositSpl: Number(plan.minimumDepositSpl),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Archive (soft delete via state machine)
  app.delete<{ Params: z.infer<typeof paramsSchema> }>(
    '/:planId',
    async (req, reply) => {
      const { planId } = req.params;

      const existing = await prisma.subscriptionPlan.findUnique({
        where: { id: planId },
      });

      if (!existing) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Plan not found' },
          timestamp: new Date().toISOString(),
        });
      }

      // Don't allow archiving if there are active agreements
      const activeAgreements = await prisma.subscriptionAgreement.count({
        where: {
          planId,
          status: { in: ['ACTIVE', 'GRACE_PERIOD'] },
        },
      });

      if (activeAgreements > 0) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'HAS_ACTIVE_AGREEMENTS',
            message: `Cannot archive plan with ${activeAgreements} active agreements. Cancel them first.`,
          },
          timestamp: new Date().toISOString(),
        });
      }

      const plan = await prisma.subscriptionPlan.update({
        where: { id: planId },
        data: { status: 'ARCHIVED' },
      });

      await prisma.auditLog.create({
        data: {
          merchantId: existing.merchantId,
          action: 'PLAN_ARCHIVED',
          entityType: 'SubscriptionPlan',
          entityId: plan.id,
          idempotencyKey: `audit_pln_archive_${plan.id}`,
        },
      });

      return reply.send({
        success: true,
        data: {
          ...plan,
          monthlyFeeSpl: Number(plan.monthlyFeeSpl),
          minimumDepositSpl: Number(plan.minimumDepositSpl),
        },
        timestamp: new Date().toISOString(),
      });
    }
  );
}
