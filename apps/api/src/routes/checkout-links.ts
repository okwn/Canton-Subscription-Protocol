import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@canton/db';
import { z } from 'zod';

const paramsSchema = z.object({
  linkId: z.string().uuid(),
});

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  planId: z.string().uuid().optional(),
  isActive: z.coerce.boolean().optional(),
});

const createBodySchema = z.object({
  planId: z.string().uuid(),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  description: z.string().max(255).optional(),
  customDepositSpl: z.number().positive().optional(),
});

const updateBodySchema = z.object({
  description: z.string().max(255).optional(),
  isActive: z.boolean().optional(),
  customDepositSpl: z.number().positive().optional(),
});

export async function checkoutLinkRoutes(app: FastifyInstance) {
  const MERCHANT_ID = 'mch_merchant_001';

  // List checkout links
  app.get('/', async (req: FastifyRequest<{ Querystring: z.infer<typeof querySchema> }>, reply: FastifyReply) => {
    const { page, pageSize, planId, isActive } = req.query;
    const skip = (page - 1) * pageSize;

    const where = {
      merchantId: MERCHANT_ID,
      ...(planId && { planId }),
      ...(isActive !== undefined && { isActive }),
    };

    const [links, total] = await Promise.all([
      prisma.checkoutLink.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          plan: {
            select: {
              id: true,
              name: true,
              slug: true,
              monthlyFeeSpl: true,
              minimumDepositSpl: true,
            },
          },
        },
      }),
      prisma.checkoutLink.count({ where }),
    ]);

    return reply.send({
      success: true,
      data: links.map((link) => ({
        ...link,
        customDepositSpl: link.customDepositSpl ? Number(link.customDepositSpl) : null,
        plan: {
          ...link.plan,
          monthlyFeeSpl: Number(link.plan.monthlyFeeSpl),
          minimumDepositSpl: Number(link.plan.minimumDepositSpl),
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
  });

  // Get checkout link by ID
  app.get<{ Params: z.infer<typeof paramsSchema> }>(
    '/:linkId',
    async (req, reply) => {
      const { linkId } = req.params;

      const link = await prisma.checkoutLink.findUnique({
        where: { id: linkId },
        include: {
          plan: true,
          agreements: {
            where: { merchantId: MERCHANT_ID },
            select: { id: true, status: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 10,
          },
        },
      });

      if (!link || link.merchantId !== MERCHANT_ID) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Checkout link not found' },
          timestamp: new Date().toISOString(),
        });
      }

      return reply.send({
        success: true,
        data: {
          ...link,
          customDepositSpl: link.customDepositSpl ? Number(link.customDepositSpl) : null,
          plan: {
            ...link.plan,
            monthlyFeeSpl: Number(link.plan.monthlyFeeSpl),
            minimumDepositSpl: Number(link.plan.minimumDepositSpl),
          },
          recentSubscriptions: link.agreements,
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Create checkout link
  app.post(
    '/',
    async (req: FastifyRequest<{ Body: z.infer<typeof createBodySchema> }>, reply: FastifyReply) => {
      const body = createBodySchema.parse(req.body);

      // Verify plan belongs to merchant
      const plan = await prisma.subscriptionPlan.findUnique({
        where: { id: body.planId },
      });

      if (!plan || plan.merchantId !== MERCHANT_ID) {
        return reply.status(404).send({
          success: false,
          error: { code: 'PLAN_NOT_FOUND', message: 'Plan not found' },
          timestamp: new Date().toISOString(),
        });
      }

      // Check slug uniqueness
      const existingSlug = await prisma.checkoutLink.findUnique({
        where: { slug: body.slug },
      });

      if (existingSlug) {
        return reply.status(400).send({
          success: false,
          error: { code: 'SLUG_EXISTS', message: 'A checkout link with this slug already exists' },
          timestamp: new Date().toISOString(),
        });
      }

      const idempotencyKey = `cl_idem_${body.slug}_${Date.now()}`;

      const link = await prisma.checkoutLink.create({
        data: {
          merchantId: MERCHANT_ID,
          planId: body.planId,
          slug: body.slug,
          description: body.description,
          customDepositSpl: body.customDepositSpl,
          isActive: true,
          idempotencyKey,
        },
        include: {
          plan: {
            select: {
              id: true,
              name: true,
              slug: true,
              monthlyFeeSpl: true,
              minimumDepositSpl: true,
            },
          },
        },
      });

      await prisma.auditLog.create({
        data: {
          merchantId: MERCHANT_ID,
          action: 'CHECKOUT_LINK_CREATED',
          entityType: 'CheckoutLink',
          entityId: link.id,
          idempotencyKey: `audit_cl_create_${link.id}`,
        },
      });

      return reply.status(201).send({
        success: true,
        data: {
          ...link,
          customDepositSpl: link.customDepositSpl ? Number(link.customDepositSpl) : null,
          plan: {
            ...link.plan,
            monthlyFeeSpl: Number(link.plan.monthlyFeeSpl),
            minimumDepositSpl: Number(link.plan.minimumDepositSpl),
          },
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Update checkout link
  app.put<{ Params: z.infer<typeof paramsSchema>; Body: z.infer<typeof updateBodySchema> }>(
    '/:linkId',
    async (req, reply) => {
      const { linkId } = req.params;
      const body = updateBodySchema.parse(req.body);

      const existing = await prisma.checkoutLink.findUnique({
        where: { id: linkId },
      });

      if (!existing || existing.merchantId !== MERCHANT_ID) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Checkout link not found' },
          timestamp: new Date().toISOString(),
        });
      }

      const link = await prisma.checkoutLink.update({
        where: { id: linkId },
        data: {
          description: body.description,
          isActive: body.isActive,
          customDepositSpl: body.customDepositSpl,
        },
        include: {
          plan: {
            select: {
              id: true,
              name: true,
              slug: true,
              monthlyFeeSpl: true,
              minimumDepositSpl: true,
            },
          },
        },
      });

      await prisma.auditLog.create({
        data: {
          merchantId: MERCHANT_ID,
          action: 'CHECKOUT_LINK_UPDATED',
          entityType: 'CheckoutLink',
          entityId: link.id,
          idempotencyKey: `audit_cl_update_${link.id}`,
        },
      });

      return reply.send({
        success: true,
        data: {
          ...link,
          customDepositSpl: link.customDepositSpl ? Number(link.customDepositSpl) : null,
          plan: {
            ...link.plan,
            monthlyFeeSpl: Number(link.plan.monthlyFeeSpl),
            minimumDepositSpl: Number(link.plan.minimumDepositSpl),
          },
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Delete (deactivate) checkout link
  app.delete<{ Params: z.infer<typeof paramsSchema> }>(
    '/:linkId',
    async (req, reply) => {
      const { linkId } = req.params;

      const existing = await prisma.checkoutLink.findUnique({
        where: { id: linkId },
      });

      if (!existing || existing.merchantId !== MERCHANT_ID) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Checkout link not found' },
          timestamp: new Date().toISOString(),
        });
      }

      // Soft delete by deactivating
      const link = await prisma.checkoutLink.update({
        where: { id: linkId },
        data: { isActive: false },
      });

      await prisma.auditLog.create({
        data: {
          merchantId: MERCHANT_ID,
          action: 'CHECKOUT_LINK_UPDATED',
          entityType: 'CheckoutLink',
          entityId: link.id,
          metadata: { action: 'deactivated' },
          idempotencyKey: `audit_cl_deactivate_${link.id}`,
        },
      });

      return reply.send({
        success: true,
        data: { id: link.id, isActive: link.isActive },
        timestamp: new Date().toISOString(),
      });
    }
  );
}
