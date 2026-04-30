import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

interface SubscriptionParams {
  subscriptionId: string;
}

export async function subscriptionRoutes(app: FastifyInstance) {
  // List all subscriptions
  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    // TODO: Fetch from database via Prisma
    return reply.send({
      success: true,
      data: [],
      timestamp: new Date().toISOString(),
    });
  });

  // Get subscription by ID
  app.get<{ Params: SubscriptionParams }>(
    '/:subscriptionId',
    async (req, reply) => {
      const { subscriptionId } = req.params;
      // TODO: Fetch from database
      return reply.send({
        success: true,
        data: {
          id: subscriptionId,
          status: 'pending',
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Create new subscription (accept offer)
  app.post('/', async (req: FastifyRequest, reply: FastifyReply) => {
    // TODO: Call commercial adapter to accept offer with topup
    return reply.status(501).send({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Use Loop SDK for subscription creation' },
      timestamp: new Date().toISOString(),
    });
  });

  // Get subscription status
  app.get<{ Params: SubscriptionParams }>(
    '/:subscriptionId/status',
    async (req, reply) => {
      const { subscriptionId } = req.params;
      return reply.send({
        success: true,
        data: {
          subscriptionId,
          status: 'active',
          balanceSPL: 0,
          nextBillingDate: null,
        },
        timestamp: new Date().toISOString(),
      });
    }
  );

  // Cancel subscription
  app.delete<{ Params: SubscriptionParams }>(
    '/:subscriptionId',
    async (req, reply) => {
      const { subscriptionId } = req.params;
      return reply.send({
        success: true,
        data: { id: subscriptionId, status: 'cancelled' },
        timestamp: new Date().toISOString(),
      });
    }
  );
}
